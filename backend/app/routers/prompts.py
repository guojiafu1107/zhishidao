"""提示词工坊 - 路由"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import PromptTemplate, PromptOptimization, PromptChain
from app.zhipu_client import zhipu_client

router = APIRouter()


# ---------- 请求体 ----------
class OptimizeRequest(BaseModel):
    original_answer: str
    expected_effect: str


class DebugRequest(BaseModel):
    template_id: int
    variables: dict = {}


class ReportRequest(BaseModel):
    prompt_text: str


class TemplateCreateRequest(BaseModel):
    name: str
    content: str
    variables: list = []


class ChainCreateRequest(BaseModel):
    name: str
    steps: list = []  # [{name, prompt_template_id}]


class ChainExecuteRequest(BaseModel):
    input_text: str


class ChainStepContinueRequest(BaseModel):
    step_index: int
    user_input: str


# ---------- 反向拆解 ----------
@router.post("/optimize")
def optimize_prompt(req: OptimizeRequest, db: Session = Depends(get_db)):
    if not zhipu_client.api_key:
        return {
            "improved_prompt": "请配置 ZHIPU_API_KEY",
            "explanation": "AI 服务未配置",
        }

    try:
        resp = zhipu_client.chat_with_json_output(
            messages=[
                {"role": "system", "content": "你是一个提示词优化专家。分析原回答的不足，生成一条能达到期望效果的改进提示词，并解释修改点。返回 JSON: {\"improved_prompt\": \"改进后的提示词\", \"explanation\": \"修改解释\"}"},
                {"role": "user", "content": f"原回答:\n{req.original_answer}\n\n期望效果:\n{req.expected_effect}"},
            ],
            max_tokens=1000,
        )

        improved = resp.get("improved_prompt", "") if resp else ""
        explanation = resp.get("explanation", "") if resp else ""

        # 保存优化记录
        record = PromptOptimization(
            original_answer=req.original_answer,
            expected_effect=req.expected_effect,
            improved_prompt=improved,
            explanation=explanation,
        )
        db.add(record)
        db.commit()

        return {"improved_prompt": improved, "explanation": explanation}
    except Exception as e:
        return {"improved_prompt": f"优化失败: {str(e)}", "explanation": ""}


# ---------- 变量调试台 ----------
@router.post("/debug")
def debug_prompt(req: DebugRequest, db: Session = Depends(get_db)):
    template = db.query(PromptTemplate).filter(PromptTemplate.id == req.template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="模板不存在")

    content = template.content
    for key, value in req.variables.items():
        content = content.replace(f"{{{{{key}}}}}", str(value))

    if not zhipu_client.api_key:
        return {"output": "请配置 ZHIPU_API_KEY", "prompt": content}

    try:
        output = zhipu_client.chat(
            messages=[{"role": "user", "content": content}],
            max_tokens=1024,
        )
        return {"output": output, "prompt": content}
    except Exception as e:
        return {"output": f"生成失败: {str(e)}", "prompt": content}


# ---------- 提示词基因报告 ----------
@router.post("/report")
def generate_report(req: ReportRequest, db: Session = Depends(get_db)):
    if not zhipu_client.api_key:
        return {
            "report": {"message": "请配置 ZHIPU_API_KEY"},
        }

    try:
        resp = zhipu_client.chat_with_json_output(
            messages=[
                {"role": "system", "content": "诊断以下提示词，返回 JSON: {\"ambiguity\": \"高/中/低\", \"ambiguity_detail\": \"说明\", \"redundancy\": \"高/中/低\", \"redundancy_detail\": \"说明\", \"hallucination_risk\": \"高/中/低\", \"hallucination_detail\": \"说明\", \"suggestions\": [\"建议1\", \"建议2\", \"建议3\"]}"},
                {"role": "user", "content": req.prompt_text[:3000]},
            ],
            max_tokens=800,
        )
        return {"report": resp or {}}
    except Exception as e:
        return {"report": {"error": str(e)}}


# ---------- 模板管理 ----------
@router.get("/templates")
def list_templates(db: Session = Depends(get_db)):
    templates = db.query(PromptTemplate).order_by(PromptTemplate.id.desc()).all()
    return [
        {"id": t.id, "name": t.name, "content": t.content, "variables": t.variables, "created_at": t.created_at}
        for t in templates
    ]


@router.post("/templates")
def create_template(req: TemplateCreateRequest, db: Session = Depends(get_db)):
    template = PromptTemplate(
        name=req.name,
        content=req.content,
        variables=req.variables,
    )
    db.add(template)
    db.commit()
    db.refresh(template)
    return {"id": template.id, "name": template.name}


@router.get("/templates/{template_id}")
def get_template(template_id: int, db: Session = Depends(get_db)):
    template = db.query(PromptTemplate).filter(PromptTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="模板不存在")
    return {
        "id": template.id,
        "name": template.name,
        "content": template.content,
        "variables": template.variables,
    }


@router.delete("/templates/{template_id}")
def delete_template(template_id: int, db: Session = Depends(get_db)):
    template = db.query(PromptTemplate).filter(PromptTemplate.id == template_id).first()
    if not template:
        raise HTTPException(status_code=404, detail="模板不存在")
    db.delete(template)
    db.commit()
    return {"message": "已删除"}


# ---------- 历史优化记录 ----------
@router.get("/optimizations")
def list_optimizations(db: Session = Depends(get_db)):
    records = db.query(PromptOptimization).order_by(PromptOptimization.id.desc()).limit(50).all()
    return [
        {
            "id": r.id,
            "original_answer": r.original_answer[:200],
            "expected_effect": r.expected_effect[:200],
            "improved_prompt": r.improved_prompt[:200],
            "explanation": r.explanation[:200],
            "created_at": r.created_at,
        }
        for r in records
    ]


# ---------- 链式动作库 ----------
@router.get("/chains")
def list_chains(db: Session = Depends(get_db)):
    chains = db.query(PromptChain).order_by(PromptChain.id.desc()).all()
    return [
        {"id": c.id, "name": c.name, "steps": c.steps, "created_at": c.created_at}
        for c in chains
    ]


@router.post("/chains")
def create_chain(req: ChainCreateRequest, db: Session = Depends(get_db)):
    chain = PromptChain(name=req.name, steps=req.steps)
    db.add(chain)
    db.commit()
    db.refresh(chain)
    return {"id": chain.id, "name": chain.name}


@router.post("/chains/{chain_id}/execute")
def execute_chain(chain_id: int, req: ChainExecuteRequest, db: Session = Depends(get_db)):
    chain = db.query(PromptChain).filter(PromptChain.id == chain_id).first()
    if not chain:
        raise HTTPException(status_code=404, detail="链不存在")

    if not chain.steps:
        return {"results": [], "message": "链为空"}

    results = []
    current_input = req.input_text

    if not zhipu_client.api_key:
        return {"results": [{"step": s.get("name", ""), "output": "请配置 AI"} for s in chain.steps]}

    for i, step in enumerate(chain.steps):
        name = step.get("name", f"步骤{i+1}")
        template_id = step.get("prompt_template_id")

        prompt = ""
        if template_id:
            template = db.query(PromptTemplate).filter(PromptTemplate.id == template_id).first()
            if template:
                prompt = template.content

        if not prompt:
            prompt = f"请基于以下输入继续处理:\n{current_input}"

        try:
            output = zhipu_client.chat(
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": current_input},
                ],
                max_tokens=1024,
            )
            current_input = output
            results.append({"step": name, "output": output})
        except Exception as e:
            results.append({"step": name, "output": f"执行失败: {str(e)}"})
            break

    return {"results": results}


@router.post("/chains/{chain_id}/step/continue")
def continue_chain_step(chain_id: int, req: ChainStepContinueRequest, db: Session = Depends(get_db)):
    chain = db.query(PromptChain).filter(PromptChain.id == chain_id).first()
    if not chain:
        raise HTTPException(status_code=404, detail="链不存在")

    if not chain.steps or req.step_index >= len(chain.steps):
        raise HTTPException(status_code=400, detail="步骤索引无效")

    step = chain.steps[req.step_index]
    name = step.get("name", f"步骤{req.step_index+1}")
    template_id = step.get("prompt_template_id")

    prompt = ""
    if template_id:
        template = db.query(PromptTemplate).filter(PromptTemplate.id == template_id).first()
        if template:
            prompt = template.content

    if not prompt:
        prompt = f"请基于以下输入继续处理:\n{req.user_input}"

    if not zhipu_client.api_key:
        return {"step": name, "output": "请配置 AI"}

    try:
        output = zhipu_client.chat(
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": req.user_input},
            ],
            max_tokens=1024,
        )
        return {"step": name, "output": output}
    except Exception as e:
        return {"step": name, "output": f"执行失败: {str(e)}"}


# ---------- 内置链式模板初始化 ----------
def init_builtin_chains(db: Session):
    """初始化内置链式模板"""
    from app.database import SessionLocal
    if db.query(PromptChain).count() == 0:
        # 创建基础模板
        t1 = PromptTemplate(
            name="选题诊断",
            content="你是一个写作专家。分析以下选题的可行性、受众和核心价值，给出诊断意见。\n选题: {{input}}",
            variables=["input"],
        )
        t2 = PromptTemplate(
            name="大纲生成",
            content="你是一个写作专家。根据以下选题诊断结果，生成详细的文章大纲。\n诊断: {{input}}",
            variables=["input"],
        )
        t3 = PromptTemplate(
            name="段落扩写",
            content="你是一个写作专家。根据大纲，扩写以下段落到300字左右。\n大纲: {{input}}",
            variables=["input"],
        )
        t4 = PromptTemplate(
            name="润色",
            content="你是一个写作润色专家。对以下文字进行润色，使其更加流畅、优美，保持原意不变。\n原文: {{input}}",
            variables=["input"],
        )
        db.add_all([t1, t2, t3, t4])
        db.commit()

        chain = PromptChain(
            name="写文章（内置）",
            steps=[
                {"name": "选题诊断", "prompt_template_id": t1.id},
                {"name": "大纲生成", "prompt_template_id": t2.id},
                {"name": "段落扩写", "prompt_template_id": t3.id},
                {"name": "润色", "prompt_template_id": t4.id},
            ],
        )
        db.add(chain)
        db.commit()
