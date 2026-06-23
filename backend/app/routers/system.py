"""系统 - 路由"""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db, SessionLocal
from app.models import DailyBriefing, Notification, User, Note, Checkin, FocusSession, Task
from app.zhipu_client import zhipu_client
from datetime import datetime, timedelta

router = APIRouter()


# ---------- 每日简报 ----------
@router.get("/daily-briefing")
def get_daily_briefing(db: Session = Depends(get_db)):
    today = datetime.now().strftime("%Y-%m-%d")
    briefing = db.query(DailyBriefing).filter(DailyBriefing.date == today).first()

    if briefing:
        return {"date": briefing.date, "content": briefing.content}

    # 如果没有，当场生成
    return {"date": today, "content": "今日简报尚未生成"}


@router.post("/daily-briefing/generate")
def force_generate_briefing(db: Session = Depends(get_db)):
    today = datetime.now().strftime("%Y-%m-%d")
    yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")

    tasks = db.query(Checkin).filter(Checkin.date == yesterday).all()
    completed = sum(1 for t in tasks if t.completed)
    total = len(tasks)

    sessions = db.query(FocusSession).filter(FocusSession.start_time >= yesterday).all()
    total_minutes = 0
    for s in sessions:
        if s.scores:
            total_minutes += len(s.scores)

    new_notes = db.query(Note).filter(Note.created_at >= yesterday).count()

    summary = f"昨日打卡 {completed}/{total}，专注 {total_minutes} 分钟，新增 {new_notes} 篇笔记。"

    content = summary
    if zhipu_client.api_key:
        try:
            content = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": "生成一段温暖简洁的每日个人成长简报，80字以内。"},
                    {"role": "user", "content": summary},
                ],
                max_tokens=200,
            )
        except Exception:
            pass

    briefing = DailyBriefing(date=today, content=content)
    db.add(briefing)
    db.commit()

    return {"date": today, "content": content}


# ---------- 通知 ----------
@router.get("/notifications")
def get_notifications(db: Session = Depends(get_db)):
    notifs = db.query(Notification).order_by(Notification.id.desc()).limit(50).all()
    return [
        {
            "id": n.id,
            "type": n.type,
            "payload": n.payload,
            "is_read": n.is_read,
            "created_at": n.created_at,
        }
        for n in notifs
    ]


@router.post("/notifications/{notif_id}/read")
def mark_notification_read(notif_id: int, db: Session = Depends(get_db)):
    notif = db.query(Notification).filter(Notification.id == notif_id).first()
    if notif:
        notif.is_read = True
        db.commit()
    return {"message": "已标记"}


@router.get("/notifications/unread-count")
def unread_count(db: Session = Depends(get_db)):
    count = db.query(Notification).filter(Notification.is_read == False).count()
    return {"count": count}


# ---------- 统计 ----------
@router.get("/stats/overview")
def get_overview(db: Session = Depends(get_db)):
    today = datetime.now().strftime("%Y-%m-%d")

    # 打卡统计
    total_tasks = db.query(Task).count()
    today_checked = db.query(Checkin).filter(Checkin.date == today, Checkin.completed == True).count()

    # 专注统计
    total_focus = db.query(FocusSession).count()
    total_notes = db.query(Note).count()
    total_templates = db.query(Note).count()  # Replace with actual PromptTemplate count if needed

    return {
        "tasks_total": total_tasks,
        "today_checked": today_checked,
        "focus_sessions": total_focus,
        "notes": total_notes,
    }


# ---------- 用户设置 ----------
@router.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    user = db.query(User).first()
    if not user:
        return {"settings": {}}
    return {"username": user.username, "settings": user.settings}


@router.post("/settings")
def update_settings(req: dict, db: Session = Depends(get_db)):
    user = db.query(User).first()
    if user:
        user.settings = req.get("settings", user.settings)
        db.commit()
    return {"message": "已更新"}


# ---------- 数据导出 ----------
@router.get("/export/all")
def export_all(db: Session = Depends(get_db)):
    notes = db.query(Note).all()
    checkins = db.query(Checkin).all()
    sessions = db.query(FocusSession).all()

    return {
        "notes": [
            {"id": n.id, "title": n.title, "content": n.content, "tags": n.tags, "created_at": n.created_at}
            for n in notes
        ],
        "checkins": [
            {"id": c.id, "task_id": c.task_id, "date": c.date, "note": c.note, "completed": c.completed}
            for c in checkins
        ],
        "focus_sessions": [
            {"id": s.id, "start_time": s.start_time, "end_time": s.end_time, "scores": s.scores}
            for s in sessions
        ],
    }
