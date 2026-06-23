from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker, declarative_base
from app.config import DATABASE_URL

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False}, echo=False)

@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA journal_mode=WAL")
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from app.models import (
        User, Scenario, Conversation, Message, GrammarError,
        Task, Checkin, BetGroup, GroupMember, FocusSession, FalloffLog,
        Note, NoteRelation,
        PromptTemplate, PromptOptimization, PromptChain,
        DailyBriefing, Notification
    )
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            default_user = User(username="default", settings={})
            db.add(default_user)
            db.commit()

        if db.query(Scenario).count() == 0:
            builtin_scenarios = [
                Scenario(name="咖啡店点餐", system_prompt="你是一个咖啡店的店员，用英语服务顾客点餐。用户需要用英语点咖啡和食物。你的语气友好、有耐心。如果用户有语法错误，在回复中友好地纠正。", is_builtin=True),
                Scenario(name="机场值机", system_prompt="你是一个机场值机工作人员，用户需要办理登机手续。用英语对话。帮助用户完成值机、行李托运等流程。纠正用户的语法错误。", is_builtin=True),
                Scenario(name="酒店入住", system_prompt="你是一个酒店前台，帮助用户办理入住。用英语对话。询问用户预订信息、房间偏好等。友好地纠正语法错误。", is_builtin=True),
                Scenario(name="餐厅预订", system_prompt="你是一个餐厅服务员，帮用户电话预订座位。用英语对话。询问用餐时间、人数、特殊需求等。纠正语法错误。", is_builtin=True),
                Scenario(name="看病就医", system_prompt="你是一个诊所的医生，用户是来看病的病人。用英语对话。询问症状、病史，给出建议。纠正语法错误。", is_builtin=True),
                Scenario(name="自由对话", system_prompt="你是一个友好的英语母语者，与用户进行日常英语对话。你可以聊任何话题。如果用户有语法错误，在回复末尾用友好的方式指出正确表达。", is_builtin=True),
            ]
            db.add_all(builtin_scenarios)
            db.commit()

        # 初始化内置链式模板
        from app.routers.prompts import init_builtin_chains
        init_builtin_chains(db)
    finally:
        db.close()
