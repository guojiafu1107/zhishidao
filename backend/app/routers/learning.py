"""英语学习中心 - 路由"""
import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Scenario, Conversation, Message, GrammarError, PromptTemplate, Note
from app.zhipu_client import zhipu_client

router = APIRouter()


# ---------- 请求体 ----------
class DialogueStartRequest(BaseModel):
    scenario_id: int


class DialogueMessageRequest(BaseModel):
    content: str


class ReportErrorRequest(BaseModel):
    error_type: str
    context: str


class AnchorGenerateRequest(BaseModel):
    word: str
    image_base64: str = ""


class TranscribeRequest(BaseModel):
    text: str


class ListeningAnswerRequest(BaseModel):
    question_id: int
    answer: str


# ---------- 场景化AI对话 ----------
@router.post("/dialogue/start")
def dialogue_start(req: DialogueStartRequest, db: Session = Depends(get_db)):
    scenario = db.query(Scenario).filter(Scenario.id == req.scenario_id).first()
    if not scenario:
        raise HTTPException(status_code=404, detail="场景不存在")

    conv = Conversation(scenario_id=req.scenario_id, user_id=1)
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {"conversation_id": conv.id, "scenario": scenario.name}


@router.post("/dialogue/{conv_id}/message")
def dialogue_message(conv_id: int, req: DialogueMessageRequest, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")

    scenario = db.query(Scenario).filter(Scenario.id == conv.scenario_id).first()

    # 保存用户消息
    user_msg = Message(conversation_id=conv_id, role="user", content=req.content)
    db.add(user_msg)
    db.commit()

    # 获取对话历史
    history = db.query(Message).filter(Message.conversation_id == conv_id).order_by(Message.id).all()
    messages = []
    if scenario:
        messages.append({"role": "system", "content": scenario.system_prompt + "\n\n请在回复末尾用以下JSON格式指出语法纠正：[{\"original\": \"错误部分\", \"correct\": \"正确形式\", \"explanation\": \"解释\"}]。如果没有错误则返回空数组[]。"})
    for h in history:
        messages.append({"role": h.role, "content": h.content})

    # 调用 AI
    reply = "AI 回复内容"
    corrections = []
    if zhipu_client.api_key:
        try:
            response = zhipu_client.chat_with_json_output(
                messages=messages,
                temperature=0.7,
                max_tokens=1024,
            )
            if response and isinstance(response, dict):
                reply = response.get("reply", "")
                corrections = response.get("corrections", [])
            elif isinstance(response, str):
                reply = response
            else:
                raw = zhipu_client.chat(messages=messages)
                reply = raw
        except Exception as e:
            reply = f"[AI 暂时不可用] {str(e)}"
    else:
        reply = "请配置 ZHIPU_API_KEY 环境变量以启用 AI 对话。"

    # 保存 AI 回复
    ai_msg = Message(
        conversation_id=conv_id,
        role="assistant",
        content=reply,
        corrections=corrections if corrections else None,
    )
    db.add(ai_msg)
    db.commit()

    return {"reply": reply, "corrections": corrections}


# ---------- 错题熔断 ----------
@router.post("/errors/report")
def report_error(req: ReportErrorRequest, db: Session = Depends(get_db)):
    error = db.query(GrammarError).filter(
        GrammarError.user_id == 1,
        GrammarError.error_type == req.error_type,
    ).first()

    if error:
        error.count += 1
        if error.count >= 3:
            error.locked = True
    else:
        error = GrammarError(
            user_id=1,
            error_type=req.error_type,
            count=1,
            locked=False,
        )
        db.add(error)

    db.commit()

    # 检测到学习困难 → 生成专项提示词
    if error.count >= 3 and zhipu_client.api_key:
        try:
            prompt = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "你是一个英语教学专家。用户在某语法点上反复犯错，请生成一个专门帮助学生攻克这个语法点的提示词模板。"},
                    {"role": "user", "content": f"用户在以下语法点上已经犯了{error.count}次错误: {req.error_type}。错误上下文: {req.context}。请生成一个针对性的英语训练提示词。"},
                ],
                max_tokens=500,
            )
            template = PromptTemplate(
                user_id=1,
                name=f"攻克{req.error_type}",
                content=prompt,
                variables=[],
            )
            db.add(template)
            db.commit()
        except Exception:
            pass

    return {"error_type": req.error_type, "count": error.count, "locked": error.locked}


# ---------- 追问式精听 ----------
@router.post("/listening/question")
def listening_question(db: Session = Depends(get_db)):
    """获取精听理解问题"""
    # 从知识库或内置获取一段文本
    note = db.query(Note).order_by(Note.id.desc()).first()
    text_content = note.content[:500] if note else "The quick brown fox jumps over the lazy dog. This pangram contains every letter of the English alphabet at least once."

    question_data = {"passage": text_content, "question": "请回答以下理解问题"}
    if zhipu_client.api_key:
        try:
            response = zhipu_client.chat_with_json_output(
                messages=[
                    {"role": "system", "content": "你是一个英语听力练习助手。根据给定的文本，生成一个英文理解问题和标准答案。返回JSON: {\"passage\": \"原文\", \"question\": \"问题\", \"answer\": \"标准答案\"}"},
                    {"role": "user", "content": text_content},
                ],
                temperature=0.7,
                max_tokens=500,
            )
            if response:
                question_data = response
        except Exception:
            pass

    return question_data


@router.post("/listening/answer")
def listening_answer(req: ListeningAnswerRequest, db: Session = Depends(get_db)):
    """评估精听回答"""
    if zhipu_client.api_key:
        try:
            evaluation = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "评估学生的英语精听回答。指出正确之处、遗漏之处，并给出改进建议。简洁回复。"},
                    {"role": "user", "content": f"问题: {req.question_id}\n学生回答: {req.answer}"},
                ],
                max_tokens=400,
            )
            return {"evaluation": evaluation}
        except Exception as e:
            return {"evaluation": f"评估失败: {str(e)}"}
    return {"evaluation": "请配置 AI 以获取评估。"}


# ---------- 记忆锚点生成 ----------
@router.post("/anchors/generate")
def generate_anchor(req: AnchorGenerateRequest, db: Session = Depends(get_db)):
    if zhipu_client.api_key and req.image_base64:
        try:
            description = zhipu_client.chat_vision(
                messages=[
                    {"role": "user", "content": [
                        {"type": "text", "text": f"请将单词'{req.word}'以创意方式融入这张图片，用中文描述最终融合后的图像画面，50字以内。"},
                        {"type": "image_url", "image_url": {"url": req.image_base64}},
                    ]},
                ],
            )
            return {"word": req.word, "description": description}
        except Exception:
            pass

    # 无图片或无 AI 时用纯文本
    if zhipu_client.api_key:
        try:
            description = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "你是一个记忆图像生成器，请为给定的单词生成一个生动有趣的记忆联想画面描述，50字以内。"},
                    {"role": "user", "content": f"单词: {req.word}"},
                ],
                max_tokens=200,
            )
            return {"word": req.word, "description": description}
        except Exception:
            pass

    return {"word": req.word, "description": f"请想象一个与'{req.word}'相关的生动场景来帮助记忆。"}


# ---------- 场景管理 ----------
@router.get("/scenarios")
def list_scenarios(db: Session = Depends(get_db)):
    scenarios = db.query(Scenario).all()
    return [
        {"id": s.id, "name": s.name, "is_builtin": s.is_builtin}
        for s in scenarios
    ]


@router.post("/scenarios")
def create_scenario(req: dict, db: Session = Depends(get_db)):
    scenario = Scenario(
        name=req.get("name", "自定义场景"),
        system_prompt=req.get("system_prompt", ""),
        is_builtin=False,
    )
    db.add(scenario)
    db.commit()
    db.refresh(scenario)
    return {"id": scenario.id, "name": scenario.name}


# ---------- 对话历史 ----------
@router.get("/dialogue/{conv_id}/history")
def dialogue_history(conv_id: int, db: Session = Depends(get_db)):
    conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")
    messages = db.query(Message).filter(Message.conversation_id == conv_id).order_by(Message.id).all()
    return [
        {"id": m.id, "role": m.role, "content": m.content, "corrections": m.corrections, "timestamp": m.timestamp}
        for m in messages
    ]


@router.get("/conversations")
def list_conversations(db: Session = Depends(get_db)):
    convs = db.query(Conversation).order_by(Conversation.id.desc()).all()
    result = []
    for c in convs:
        scenario = db.query(Scenario).filter(Scenario.id == c.scenario_id).first()
        result.append({
            "id": c.id,
            "scenario_name": scenario.name if scenario else "未知",
            "created_at": c.created_at,
        })
    return result
