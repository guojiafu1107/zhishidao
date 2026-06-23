"""打卡社区 - 路由"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from datetime import datetime
from app.database import get_db
from app.models import Task, Checkin, BetGroup, GroupMember, FocusSession, FalloffLog, Notification
from app.zhipu_client import zhipu_client

router = APIRouter()
focus_router = APIRouter()


# ---------- 请求体 ----------
class TaskCreateRequest(BaseModel):
    name: str
    frequency: str = "daily"
    bet_group_id: int | None = None


class CheckinRequest(BaseModel):
    note: str = ""


class BetGroupCreateRequest(BaseModel):
    name: str
    stake: float = 0.0


class JoinGroupRequest(BaseModel):
    invite_code: str


class FocusStartRequest(BaseModel):
    pass


class FocusScoreRequest(BaseModel):
    score: float


class FalloffRequest(BaseModel):
    task_id: int
    date: str
    reason: str
    adjustment: str


# ---------- 任务管理 ----------
@router.post("/tasks")
def create_task(req: TaskCreateRequest, db: Session = Depends(get_db)):
    task = Task(
        user_id=1,
        name=req.name,
        frequency=req.frequency,
        bet_group_id=req.bet_group_id,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return {"id": task.id, "name": task.name, "frequency": task.frequency}


@router.get("/tasks")
def list_tasks(db: Session = Depends(get_db)):
    tasks = db.query(Task).filter(Task.user_id == 1).all()
    return [
        {"id": t.id, "name": t.name, "frequency": t.frequency, "bet_group_id": t.bet_group_id, "created_at": t.created_at}
        for t in tasks
    ]


@router.delete("/tasks/{task_id}")
def delete_task(task_id: int, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == 1).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    db.delete(task)
    db.commit()
    return {"message": "已删除"}


# ---------- 打卡 ----------
@router.post("/{task_id}/check")
def do_checkin(task_id: int, req: CheckinRequest, db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == 1).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    today = datetime.now().strftime("%Y-%m-%d")
    existing = db.query(Checkin).filter(
        Checkin.task_id == task_id,
        Checkin.date == today,
    ).first()
    if existing:
        existing.note = req.note or existing.note
        existing.completed = True
        db.commit()
        return {"message": "已更新打卡", "id": existing.id}

    checkin = Checkin(task_id=task_id, date=today, note=req.note, completed=True)
    db.add(checkin)
    db.commit()
    return {"message": "打卡成功", "id": checkin.id}


@router.get("/status")
def today_status(db: Session = Depends(get_db)):
    today = datetime.now().strftime("%Y-%m-%d")
    tasks = db.query(Task).filter(Task.user_id == 1).all()
    result = []
    for t in tasks:
        checkin = db.query(Checkin).filter(
            Checkin.task_id == t.id,
            Checkin.date == today,
        ).first()
        result.append({
            "task_id": t.id,
            "task_name": t.name,
            "completed": checkin.completed if checkin else False,
            "note": checkin.note if checkin else "",
        })
    return {"date": today, "tasks": result}


# ---------- 对赌群组 ----------
@router.post("/bet-groups")
def create_bet_group(req: BetGroupCreateRequest, db: Session = Depends(get_db)):
    import uuid
    invite_code = str(uuid.uuid4())[:8]
    group = BetGroup(name=req.name, stake=req.stake, invite_code=invite_code)
    db.add(group)
    db.commit()
    db.refresh(group)

    # 创建者自动加入
    member = GroupMember(group_id=group.id, user_id=1)
    db.add(member)
    db.commit()

    return {"id": group.id, "name": group.name, "invite_code": invite_code}


@router.post("/bet-groups/join")
def join_bet_group(req: JoinGroupRequest, db: Session = Depends(get_db)):
    group = db.query(BetGroup).filter(BetGroup.invite_code == req.invite_code).first()
    if not group:
        raise HTTPException(status_code=404, detail="无效的邀请码")

    existing = db.query(GroupMember).filter(
        GroupMember.group_id == group.id,
        GroupMember.user_id == 1,
    ).first()
    if existing:
        return {"message": "你已在该群组中"}

    member = GroupMember(group_id=group.id, user_id=1)
    db.add(member)
    db.commit()
    return {"message": "加入成功", "group_name": group.name}


@router.get("/bet-groups")
def list_bet_groups(db: Session = Depends(get_db)):
    memberships = db.query(GroupMember).filter(GroupMember.user_id == 1).all()
    group_ids = [m.group_id for m in memberships]
    groups = db.query(BetGroup).filter(BetGroup.id.in_(group_ids)).all() if group_ids else []
    return [
        {"id": g.id, "name": g.name, "stake": g.stake, "invite_code": g.invite_code}
        for g in groups
    ]


# ---------- 焦虑粉碎机 ----------
@router.post("/falloff")
def submit_falloff(req: FalloffRequest, db: Session = Depends(get_db)):
    log = FalloffLog(
        task_id=req.task_id,
        date=req.date,
        reason=req.reason,
        adjustment=req.adjustment,
    )
    db.add(log)
    db.commit()

    # 联动: 将复盘内容自动添加为知识库笔记
    from app.models import Note
    note = Note(
        title=f"打卡复盘 {req.date}",
        content=f"任务ID: {req.task_id}\n原因: {req.reason}\n调整措施: {req.adjustment}",
        tags="#自律/复盘",
    )
    db.add(note)
    db.commit()

    return {"message": "复盘已记录，已自动存入知识库"}


# ---------- 专注 ----------
@focus_router.post("/session/start")
def focus_start(req: FocusStartRequest, db: Session = Depends(get_db)):
    session = FocusSession(
        user_id=1,
        start_time=datetime.now().isoformat(),
        scores=[],
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return {"session_id": session.id, "start_time": session.start_time}


@focus_router.post("/session/{session_id}/score")
def focus_score(session_id: int, req: FocusScoreRequest, db: Session = Depends(get_db)):
    session = db.query(FocusSession).filter(FocusSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="会话不存在")

    scores = session.scores or []
    scores.append(req.score)
    session.scores = scores
    db.commit()
    return {"message": "分数已记录"}


@focus_router.post("/session/{session_id}/end")
def focus_end(session_id: int, db: Session = Depends(get_db)):
    session = db.query(FocusSession).filter(FocusSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="会话不存在")

    session.end_time = datetime.now().isoformat()
    db.commit()

    scores = session.scores or []
    avg_score = sum(scores) / len(scores) if scores else 0
    minutes = len(scores)

    return {
        "session_id": session.id,
        "start_time": session.start_time,
        "end_time": session.end_time,
        "minutes": minutes,
        "average_score": round(avg_score, 1),
    }
