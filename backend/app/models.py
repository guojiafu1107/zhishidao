from sqlalchemy import Column, Integer, String, Text, Boolean, Float, JSON, BLOB, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from app.database import Base
from datetime import datetime


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    username = Column(String, unique=True)
    settings = Column(JSON, default={})
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class Scenario(Base):
    __tablename__ = "scenarios"
    id = Column(Integer, primary_key=True)
    name = Column(String)
    system_prompt = Column(Text)
    is_builtin = Column(Boolean, default=False)


class Conversation(Base):
    __tablename__ = "conversations"
    id = Column(Integer, primary_key=True)
    scenario_id = Column(Integer, ForeignKey("scenarios.id"))
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    created_at = Column(String, default=lambda: datetime.now().isoformat())
    messages = relationship("Message", back_populates="conversation", order_by="Message.id")


class Message(Base):
    __tablename__ = "messages"
    id = Column(Integer, primary_key=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"))
    role = Column(String)  # user / assistant
    content = Column(Text)
    corrections = Column(JSON, nullable=True)
    timestamp = Column(String, default=lambda: datetime.now().isoformat())
    conversation = relationship("Conversation", back_populates="messages")


class GrammarError(Base):
    __tablename__ = "grammar_errors"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    error_type = Column(String)
    count = Column(Integer, default=0)
    locked = Column(Boolean, default=False)


class Task(Base):
    __tablename__ = "tasks"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    name = Column(String)
    frequency = Column(String, default="daily")
    bet_group_id = Column(Integer, ForeignKey("bet_groups.id"), nullable=True)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class Checkin(Base):
    __tablename__ = "checkins"
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey("tasks.id"))
    date = Column(String)
    note = Column(Text, nullable=True)
    completed = Column(Boolean, default=True)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class BetGroup(Base):
    __tablename__ = "bet_groups"
    id = Column(Integer, primary_key=True)
    name = Column(String)
    stake = Column(Float, default=0.0)
    invite_code = Column(String, unique=True)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class GroupMember(Base):
    __tablename__ = "group_members"
    id = Column(Integer, primary_key=True)
    group_id = Column(Integer, ForeignKey("bet_groups.id"))
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    joined_date = Column(String, default=lambda: datetime.now().isoformat())


class FocusSession(Base):
    __tablename__ = "focus_sessions"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    start_time = Column(String)
    end_time = Column(String, nullable=True)
    scores = Column(JSON, default=[])


class FalloffLog(Base):
    __tablename__ = "falloff_logs"
    id = Column(Integer, primary_key=True)
    task_id = Column(Integer, ForeignKey("tasks.id"))
    date = Column(String)
    reason = Column(Text)
    adjustment = Column(Text)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class Note(Base):
    __tablename__ = "notes"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    title = Column(String)
    content = Column(Text)
    summary = Column(Text, nullable=True)
    tags = Column(String, nullable=True)
    source_url = Column(String, nullable=True)
    embedding = Column(BLOB, nullable=True)
    created_at = Column(String, default=lambda: datetime.now().isoformat())
    review_interval = Column(Integer, default=1)
    next_review_at = Column(String, nullable=True)
    is_important = Column(Boolean, default=False)
    importance_score = Column(Float, default=0.0)


class NoteRelation(Base):
    __tablename__ = "note_relations"
    id = Column(Integer, primary_key=True)
    source_note_id = Column(Integer, ForeignKey("notes.id"))
    target_note_id = Column(Integer, ForeignKey("notes.id"))
    relation = Column(String)  # supports / opposes / complements


class PromptTemplate(Base):
    __tablename__ = "prompt_templates"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    name = Column(String)
    content = Column(Text)
    variables = Column(JSON, default=[])
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class PromptOptimization(Base):
    __tablename__ = "prompt_optimizations"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    original_answer = Column(Text)
    expected_effect = Column(Text)
    improved_prompt = Column(Text)
    explanation = Column(Text)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class PromptChain(Base):
    __tablename__ = "prompt_chains"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    name = Column(String)
    steps = Column(JSON, default=[])
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class DailyBriefing(Base):
    __tablename__ = "daily_briefings"
    id = Column(Integer, primary_key=True)
    date = Column(String)
    content = Column(Text)
    created_at = Column(String, default=lambda: datetime.now().isoformat())


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), default=1)
    type = Column(String)
    payload = Column(JSON, default={})
    is_read = Column(Boolean, default=False)
    created_at = Column(String, default=lambda: datetime.now().isoformat())
