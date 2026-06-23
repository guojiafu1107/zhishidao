"""知识库 - 路由"""
import json
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from app.database import get_db
from app.models import Note, NoteRelation, Notification
from app.zhipu_client import zhipu_client

router = APIRouter()


# ---------- 请求体 ----------
class ClipRequest(BaseModel):
    url: str = ""
    content: str = ""
    title: str = ""


class NoteCreateRequest(BaseModel):
    title: str
    content: str
    tags: str = ""
    source_url: str = ""


class NoteRelationRequest(BaseModel):
    target_note_id: int
    relation: str  # supports/opposes/complements


class BriefingRequest(BaseModel):
    content: str


class ReviewSubmitRequest(BaseModel):
    note_id: int
    answer: str


# ---------- 剪藏 ----------
@router.post("/clip")
def clip_content(req: ClipRequest, db: Session = Depends(get_db)):
    content = req.content
    title = req.title or "未命名剪藏"

    summary = ""
    tags = ""
    if zhipu_client.api_key and content:
        try:
            resp = zhipu_client.chat_with_json_output(
                messages=[
                    {"role": "system", "content": "分析以下文本，返回 JSON: {\"summary\": \"100字以内摘要\", \"tags\": \"标签1,标签2,标签3\"}"},
                    {"role": "user", "content": content[:3000]},
                ],
                max_tokens=500,
            )
            if resp:
                summary = resp.get("summary", "")
                tags = resp.get("tags", "")
        except Exception:
            pass

    # 生成 embedding
    embedding_bytes = None
    if zhipu_client.api_key and content:
        try:
            embeddings = zhipu_client.embedding([content[:1000]])
            if embeddings:
                import numpy as np
                embedding_bytes = np.array(embeddings[0], dtype=np.float32).tobytes()
        except Exception:
            pass

    note = Note(
        title=title,
        content=content,
        summary=summary,
        tags=tags,
        source_url=req.url or None,
        embedding=embedding_bytes,
        next_review_at=(datetime.now() + timedelta(days=1)).isoformat(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    # 异步触发矛盾检测
    if embedding_bytes and zhipu_client.api_key:
        _check_relations(note, db)

    return {"id": note.id, "title": note.title, "summary": summary, "tags": tags}


def _check_relations(new_note: Note, db: Session):
    """检测新笔记与已有笔记的关系"""
    import numpy as np
    notes = db.query(Note).filter(
        Note.id != new_note.id,
        Note.embedding.isnot(None),
    ).limit(20).all()

    if not notes or not new_note.embedding:
        return

    new_vec = np.frombuffer(new_note.embedding, dtype=np.float32)
    similarities = []
    for n in notes:
        if n.embedding:
            vec = np.frombuffer(n.embedding, dtype=np.float32)
            sim = np.dot(new_vec, vec) / (np.linalg.norm(new_vec) * np.linalg.norm(vec) + 1e-8)
            similarities.append((n, sim))

    similarities.sort(key=lambda x: x[1], reverse=True)
    top_5 = similarities[:5]

    if not top_5:
        return

    # 用 AI 判断关系
    summaries_text = "\n".join([f"笔记{i+1}: {n.summary or n.title}" for i, (n, _) in enumerate(top_5)])
    try:
        resp = zhipu_client.chat_with_json_output(
            messages=[
                {"role": "system", "content": "判断新笔记与以下已有笔记的关系。返回 JSON 数组: [{\"note_index\": 1, \"relation\": \"supports/opposes/complements\"}]"},
                {"role": "user", "content": f"新笔记: {new_note.summary or new_note.title}\n\n已有笔记:\n{summaries_text}"},
            ],
            max_tokens=500,
        )
        if resp and isinstance(resp, list):
            for rel in resp:
                idx = rel.get("note_index", 0) - 1
                if 0 <= idx < len(top_5):
                    target_note = top_5[idx][0]
                    relation = NoteRelation(
                        source_note_id=new_note.id,
                        target_note_id=target_note.id,
                        relation=rel.get("relation", "complements"),
                    )
                    db.add(relation)
            db.commit()
    except Exception:
        pass


# ---------- 笔记 CRUD ----------
@router.get("/notes")
def list_notes(
    q: str = Query(default=""),
    tag: str = Query(default=""),
    db: Session = Depends(get_db),
):
    query = db.query(Note)

    if q:
        query = query.filter(
            (Note.title.contains(q)) | (Note.content.contains(q))
        )
    if tag:
        query = query.filter(Note.tags.contains(tag))

    notes = query.order_by(Note.id.desc()).limit(50).all()
    return [
        {
            "id": n.id,
            "title": n.title,
            "summary": n.summary,
            "tags": n.tags,
            "source_url": n.source_url,
            "created_at": n.created_at,
            "is_important": n.is_important,
            "next_review_at": n.next_review_at,
        }
        for n in notes
    ]


@router.get("/notes/{note_id}")
def get_note(note_id: int, db: Session = Depends(get_db)):
    note = db.query(Note).filter(Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="笔记不存在")

    # 获取关系
    relations = db.query(NoteRelation).filter(
        (NoteRelation.source_note_id == note_id) | (NoteRelation.target_note_id == note_id)
    ).all()
    rel_list = []
    for r in relations:
        other_id = r.target_note_id if r.source_note_id == note_id else r.source_note_id
        other = db.query(Note).filter(Note.id == other_id).first()
        rel_list.append({
            "note_id": other_id,
            "note_title": other.title if other else "",
            "relation": r.relation,
        })

    return {
        "id": note.id,
        "title": note.title,
        "content": note.content,
        "summary": note.summary,
        "tags": note.tags,
        "source_url": note.source_url,
        "is_important": note.is_important,
        "importance_score": note.importance_score,
        "created_at": note.created_at,
        "review_interval": note.review_interval,
        "next_review_at": note.next_review_at,
        "relations": rel_list,
    }


@router.post("/notes")
def create_note(req: NoteCreateRequest, db: Session = Depends(get_db)):
    note = Note(
        title=req.title,
        content=req.content,
        tags=req.tags,
        source_url=req.source_url,
        next_review_at=(datetime.now() + timedelta(days=1)).isoformat(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)
    return {"id": note.id, "title": note.title}


@router.put("/notes/{note_id}")
def update_note(note_id: int, req: dict, db: Session = Depends(get_db)):
    note = db.query(Note).filter(Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="笔记不存在")

    if "title" in req:
        note.title = req["title"]
    if "content" in req:
        note.content = req["content"]
    if "tags" in req:
        note.tags = req["tags"]
    if "is_important" in req:
        note.is_important = req["is_important"]

    db.commit()
    return {"message": "已更新"}


@router.delete("/notes/{note_id}")
def delete_note(note_id: int, db: Session = Depends(get_db)):
    note = db.query(Note).filter(Note.id == note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="笔记不存在")
    db.delete(note)
    db.commit()
    return {"message": "已删除"}


# ---------- 语义搜索 ----------
@router.post("/notes/search/semantic")
def semantic_search(req: dict, db: Session = Depends(get_db)):
    query = req.get("query", "")
    if not query or not zhipu_client.api_key:
        return {"results": []}

    import numpy as np
    try:
        embeddings = zhipu_client.embedding([query])
        if not embeddings:
            return {"results": []}
        query_vec = np.array(embeddings[0], dtype=np.float32)
    except Exception:
        return {"results": []}

    notes = db.query(Note).filter(Note.embedding.isnot(None)).all()
    results = []
    for n in notes:
        if n.embedding:
            vec = np.frombuffer(n.embedding, dtype=np.float32)
            sim = float(np.dot(query_vec, vec) / (np.linalg.norm(query_vec) * np.linalg.norm(vec) + 1e-8))
            results.append({"note": n, "similarity": sim})

    results.sort(key=lambda x: x["similarity"], reverse=True)
    return {
        "results": [
            {
                "id": r["note"].id,
                "title": r["note"].title,
                "summary": r["note"].summary,
                "similarity": round(r["similarity"], 3),
            }
            for r in results[:10]
        ]
    }


# ---------- 笔记关系 ----------
@router.post("/notes/{note_id}/relations")
def add_relation(note_id: int, req: NoteRelationRequest, db: Session = Depends(get_db)):
    source = db.query(Note).filter(Note.id == note_id).first()
    target = db.query(Note).filter(Note.id == req.target_note_id).first()
    if not source or not target:
        raise HTTPException(status_code=404, detail="笔记不存在")

    relation = NoteRelation(
        source_note_id=note_id,
        target_note_id=req.target_note_id,
        relation=req.relation,
    )
    db.add(relation)
    db.commit()
    return {"message": "关系已添加"}


# ---------- 三句话简报 ----------
@router.post("/briefing")
def generate_briefing(req: BriefingRequest, db: Session = Depends(get_db)):
    if not zhipu_client.api_key:
        return {"briefing": {"what": "请配置 AI", "how": "", "use": ""}}

    try:
        resp = zhipu_client.chat_with_json_output(
            messages=[
                {"role": "system", "content": "将以下内容总结为三句话，返回 JSON: {\"what\": \"说的是什么\", \"how\": \"怎么说的/论证\", \"use\": \"对我有什么用\"}。每句话不超过30字。"},
                {"role": "user", "content": req.content[:5000]},
            ],
            max_tokens=500,
        )
        if resp:
            return {"briefing": resp}
    except Exception:
        pass

    return {"briefing": {"what": "分析失败", "how": "", "use": ""}}


# ---------- 遗忘提醒 ----------
@router.get("/review/next")
def get_next_review(db: Session = Depends(get_db)):
    now = datetime.now().isoformat()
    note = db.query(Note).filter(
        Note.next_review_at.isnot(None),
        Note.next_review_at <= now,
    ).order_by(Note.next_review_at).first()

    if not note:
        return {"message": "暂无待复习笔记"}

    # 生成谜题
    puzzle = f"请回忆以下内容的要点: {note.title}"
    if zhipu_client.api_key:
        try:
            puzzle = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "根据以下笔记内容，生成一个简短的问答谜题来帮助复习。只输出问题，不要答案。"},
                    {"role": "user", "content": note.content[:1000]},
                ],
                max_tokens=200,
            )
        except Exception:
            pass

    return {"note_id": note.id, "title": note.title, "puzzle": puzzle}


@router.post("/review/submit")
def submit_review(req: ReviewSubmitRequest, db: Session = Depends(get_db)):
    note = db.query(Note).filter(Note.id == req.note_id).first()
    if not note:
        raise HTTPException(status_code=404, detail="笔记不存在")

    # 评估回答
    feedback = "好的，请根据提示回忆内容。"
    if zhipu_client.api_key:
        try:
            feedback = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "评估用户对笔记内容的回忆情况。简短评价，鼓励为主。"},
                    {"role": "user", "content": f"笔记内容: {note.content[:500]}\n用户回答: {req.answer}"},
                ],
                max_tokens=200,
            )
        except Exception:
            pass

    # 更新复习间隔 (艾宾浩斯: 1,2,4,7,15 天)
    intervals = [1, 2, 4, 7, 15, 30]
    current = note.review_interval
    next_idx = min(intervals.index(current) + 1, len(intervals) - 1) if current in intervals else 0
    note.review_interval = intervals[next_idx]
    note.next_review_at = (datetime.now() + timedelta(days=intervals[next_idx])).isoformat()
    db.commit()

    return {"feedback": feedback, "next_review_days": intervals[next_idx]}


# ---------- 标签 ----------
@router.get("/tags")
def list_tags(db: Session = Depends(get_db)):
    notes = db.query(Note.tags).filter(Note.tags.isnot(None), Note.tags != "").all()
    tag_set = set()
    for (tags_str,) in notes:
        for t in tags_str.split(","):
            tag = t.strip()
            if tag:
                tag_set.add(tag)
    return {"tags": sorted(tag_set)}


# ---------- 导出 ----------
@router.get("/export")
def export_knowledge(db: Session = Depends(get_db)):
    notes = db.query(Note).all()
    md_lines = ["# 智识岛知识库导出\n"]
    for n in notes:
        md_lines.append(f"## {n.title}")
        if n.tags:
            md_lines.append(f"标签: {n.tags}")
        if n.summary:
            md_lines.append(f"摘要: {n.summary}")
        md_lines.append(f"\n{n.content}\n")
        md_lines.append("---\n")
    return {"markdown": "\n".join(md_lines)}
