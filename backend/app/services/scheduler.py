"""联动引擎 - 定时任务调度"""
from datetime import datetime, timedelta
from apscheduler.schedulers.background import BackgroundScheduler
from app.database import SessionLocal
from app.models import (
    Checkin, Task, FocusSession, Note, Notification,
    DailyBriefing, User, PromptTemplate
)
from app.zhipu_client import zhipu_client

scheduler = BackgroundScheduler()


def _generate_daily_briefing():
    """每日凌晨生成简报"""
    db = SessionLocal()
    try:
        today = datetime.now().strftime("%Y-%m-%d")
        yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")

        # 汇总昨日数据
        tasks = db.query(Checkin).filter(Checkin.date == yesterday).all()
        completed = sum(1 for t in tasks if t.completed)
        total = len(tasks)
        checkin_summary = f"打卡: {completed}/{total}"

        # 专注数据
        sessions = db.query(FocusSession).filter(
            FocusSession.start_time >= yesterday,
            FocusSession.start_time < today,
        ).all()
        total_focus_minutes = 0
        for s in sessions:
            if s.scores:
                total_focus_minutes += len(s.scores)
        focus_summary = f"专注: {total_focus_minutes}分钟"

        # 知识库
        new_notes = db.query(Note).filter(
            Note.created_at >= yesterday,
            Note.created_at < today,
        ).count()
        knowledge_summary = f"新笔记: {new_notes}篇"

        # 调用 AI 生成简报
        summary_text = f"昨日概况: {checkin_summary}, {focus_summary}, {knowledge_summary}。"
        if zhipu_client.api_key:
            try:
                response = zhipu_client.chat(
                    messages=[
                        {"role": "system", "content": "你是一个个人成长助手，请根据以下数据生成一段温暖、鼓励性的每日简报，80字以内。"},
                        {"role": "user", "content": summary_text},
                    ],
                    max_tokens=300,
                )
                content = response
            except Exception:
                content = summary_text
        else:
            content = summary_text

        briefing = DailyBriefing(date=today, content=content)
        db.add(briefing)
        db.commit()
    except Exception as e:
        print(f"[Scheduler] 生成简报失败: {e}")
    finally:
        db.close()


def _analyze_focus_peak():
    """分析专注峰值时段并写入知识库"""
    db = SessionLocal()
    try:
        yesterday = (datetime.now() - timedelta(days=1)).strftime("%Y-%m-%d")
        today = datetime.now().strftime("%Y-%m-%d")

        sessions = db.query(FocusSession).filter(
            FocusSession.start_time >= yesterday,
            FocusSession.start_time < today,
        ).all()

        if not sessions:
            return

        # 按小时统计平均专注分
        hour_scores = {}
        for s in sessions:
            if not s.scores:
                continue
            try:
                start_hour = int(datetime.fromisoformat(s.start_time).strftime("%H"))
                for i, score in enumerate(s.scores):
                    hour = (start_hour + i // 60) % 24
                    if hour not in hour_scores:
                        hour_scores[hour] = []
                    hour_scores[hour].append(score)
            except (ValueError, TypeError):
                continue

        if not hour_scores:
            return

        # 找峰值时段
        avg_by_hour = {h: sum(s) / len(s) for h, s in hour_scores.items()}
        peak_hour = max(avg_by_hour, key=avg_by_hour.get)
        peak_score = avg_by_hour[peak_hour]

        content = f"昨日专注分析: 峰值时段为 {peak_hour}:00 左右，平均专注分数 {peak_score:.0f}/100。建议在该时段安排重要学习任务。"
        note = Note(
            title=f"个人效能报告 {yesterday}",
            content=content,
            tags="#个人效能",
        )
        db.add(note)
        db.commit()
    except Exception as e:
        print(f"[Scheduler] 专注分析失败: {e}")
    finally:
        db.close()


def _check_review_reminders():
    """检查复习提醒"""
    db = SessionLocal()
    try:
        now = datetime.now().isoformat()
        due_notes = db.query(Note).filter(
            Note.next_review_at.isnot(None),
            Note.next_review_at <= now,
        ).all()

        for note in due_notes:
            # 检查是否已有提醒
            existing = db.query(Notification).filter(
                Notification.type == "review_due",
                Notification.payload.contains(str(note.id)),
                Notification.created_at >= datetime.now().strftime("%Y-%m-%d"),
            ).first()
            if existing:
                continue

            notif = Notification(
                type="review_due",
                payload={"note_id": note.id, "title": note.title},
            )
            db.add(notif)

        db.commit()
    except Exception as e:
        print(f"[Scheduler] 复习提醒失败: {e}")
    finally:
        db.close()


def _check_milestones():
    """检查里程碑并生成夸夸信"""
    db = SessionLocal()
    try:
        user = db.query(User).first()
        if not user:
            return

        # 统计连续打卡天数
        today = datetime.now()
        consecutive = 0
        for i in range(1, 366):
            day = (today - timedelta(days=i)).strftime("%Y-%m-%d")
            checkins = db.query(Checkin).filter(Checkin.date == day).all()
            if checkins and all(c.completed for c in checkins):
                consecutive += 1
            else:
                break

        milestones = [7, 30, 100, 200, 365]
        for ms in milestones:
            if consecutive == ms:
                existing = db.query(Notification).filter(
                    Notification.type == "milestone",
                    Notification.payload.contains(str(ms)),
                    Notification.created_at >= today.strftime("%Y-%m-%d"),
                ).first()
                if existing:
                    continue

                compliment = f"恭喜你连续打卡 {ms} 天！你是最棒的！"
                if zhipu_client.api_key and user.settings:
                    idol = user.settings.get("idol", "")
                    if idol:
                        try:
                            response = zhipu_client.chat(
                                messages=[
                                    {"role": "system", "content": f"请你模仿{idol}的口吻和风格，给一位连续坚持打卡{ms}天的学习者写一封简短温暖的夸夸信，80字以内。"},
                                    {"role": "user", "content": f"我已经连续打卡{ms}天了，请鼓励我！"},
                                ],
                                max_tokens=300,
                            )
                            compliment = response
                        except Exception:
                            pass

                notif = Notification(
                    type="milestone",
                    payload={"days": ms, "message": compliment},
                )
                db.add(notif)
                break

        db.commit()
    except Exception as e:
        print(f"[Scheduler] 里程碑检查失败: {e}")
    finally:
        db.close()


def start_scheduler():
    scheduler.add_job(_generate_daily_briefing, "cron", hour=2, minute=0, id="daily_briefing")
    scheduler.add_job(_analyze_focus_peak, "cron", hour=3, minute=0, id="focus_analysis")
    scheduler.add_job(_check_review_reminders, "cron", hour=8, minute=0, id="review_reminder")
    scheduler.add_job(_check_milestones, "cron", hour=9, minute=0, id="milestone_check")
    scheduler.start()
    print("[Scheduler] 定时任务已启动")
