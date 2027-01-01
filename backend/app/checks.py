"""Validation checks for interview sessions.

The Next.js app posts its generated interview state here so the Python backend
can independently verify that the resume/JD grounding, strict five-stage order,
question plan, coding stubs and interviewer output are all healthy.
"""
from __future__ import annotations

import re
from typing import Any

ALLOWED_MODES = {
    "technical",
    "dsa",
    "hr",
    "behavioral",
    "resume",
    "full",
    "system_design",
    "sql",
    "mixed",
    "tech_dsa",
    "coding_only",
}

STAGE_SEQUENCE = (
    "introduction",
    "technical",
    "coding",
    "system_design",
    "conclusion",
)
PLAN_STAGE_ORDER = {
    "introduction": 0,
    "technical": 1,
    "coding": 2,
    "system_design": 3,
}
TERMINAL_PHASES = {"conclusion", "done"}
MIN_RESUME_CHARS = 40
MIN_JD_CHARS = 40


def _check(
    check_id: str,
    label: str,
    status: str,
    detail: str,
) -> dict[str, str]:
    return {
        "id": check_id,
        "label": label,
        "status": status,
        "detail": detail,
    }


def _as_dict(value: Any) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _text(value: Any) -> str:
    return value.strip() if isinstance(value, str) else ""


def validate_interview_payload(payload: dict[str, Any]) -> dict[str, Any]:
    state = _as_dict(payload.get("state"))
    config = _as_dict(payload.get("config")) or _as_dict(state.get("config"))
    response_text = _text(payload.get("response"))

    checks: list[dict[str, str]] = []

    # 1. Core topic
    topic = _text(config.get("topic"))
    if topic:
        checks.append(_check("topic", "Interview topic", "pass", f"Topic: {topic}"))
    else:
        checks.append(
            _check("topic", "Interview topic", "fail", "An interview topic or role is required.")
        )

    # 2. Duration
    raw_duration = config.get("durationMinutes", 30)
    try:
        duration = int(raw_duration)
    except (TypeError, ValueError):
        duration = -1
    if duration < 5 or duration > 120:
        checks.append(
            _check(
                "duration",
                "Interview duration",
                "fail",
                f"Duration {raw_duration!r} is outside the supported 5-120 minute range.",
            )
        )
    elif duration > 90:
        checks.append(
            _check(
                "duration",
                "Interview duration",
                "warn",
                f"{duration} minutes is long; confirm the pacing still fits the timeline.",
            )
        )
    else:
        checks.append(
            _check("duration", "Interview duration", "pass", f"{duration} minutes")
        )

    # 3. Mode
    mode = _text(config.get("mode")).lower()
    if mode in ALLOWED_MODES:
        checks.append(_check("mode", "Interview mode", "pass", f"Mode: {mode}"))
    else:
        checks.append(
            _check(
                "mode",
                "Interview mode",
                "fail",
                f"Unknown interview mode: {mode or '(missing)'}",
            )
        )

    # 4. Resume grounding
    structured_resume = _as_dict(config.get("structuredResume"))
    resume_text = _text(config.get("resumeText"))
    has_resume = bool(structured_resume) or len(resume_text) >= MIN_RESUME_CHARS
    resume_required = mode in {"resume", "full"}
    if has_resume:
        source = "structured profile" if structured_resume else f"{len(resume_text)} chars"
        checks.append(
            _check("resume", "Resume grounding", "pass", f"Resume attached ({source}).")
        )
    elif resume_required:
        checks.append(
            _check(
                "resume",
                "Resume grounding",
                "fail",
                f"Mode '{mode}' requires a resume (upload or paste at least {MIN_RESUME_CHARS} chars).",
            )
        )
    else:
        checks.append(
            _check(
                "resume",
                "Resume grounding",
                "warn",
                "No resume attached; questions will not be resume-grounded.",
            )
        )

    # 5. Job description grounding
    job_description = _text(config.get("jobDescription"))
    jd_required = mode == "resume"
    if len(job_description) >= MIN_JD_CHARS:
        checks.append(
            _check(
                "job_description",
                "Job description grounding",
                "pass",
                f"Job description attached ({len(job_description)} chars).",
            )
        )
    elif jd_required:
        checks.append(
            _check(
                "job_description",
                "Job description grounding",
                "fail",
                f"Resume-based interviews require a pasted job description ({MIN_JD_CHARS}+ chars).",
            )
        )
    else:
        checks.append(
            _check(
                "job_description",
                "Job description grounding",
                "warn",
                "No job description attached; questions will not be JD-grounded.",
            )
        )

    # 6. Programming language
    language = _text(config.get("programmingLanguage")).lower()
    if language:
        checks.append(
            _check("language", "Coding language", "pass", f"Language: {language}")
        )
    elif mode in {"resume", "coding_only", "dsa", "tech_dsa"}:
        checks.append(
            _check(
                "language",
                "Coding language",
                "warn",
                "No explicit language; it should be auto-detected from the resume.",
            )
        )
    else:
        checks.append(
            _check("language", "Coding language", "pass", "Not required for this mode.")
        )

    # 7. Phase
    phase = _text(state.get("phase") or payload.get("phase")).lower()
    if phase:
        if phase in STAGE_SEQUENCE or phase in TERMINAL_PHASES:
            checks.append(_check("phase", "Interview phase", "pass", f"Phase: {phase}"))
        else:
            checks.append(
                _check(
                    "phase",
                    "Interview phase",
                    "fail",
                    f"'{phase}' is not part of the strict five-stage flow.",
                )
            )

    # 8. Question plan ordering, completeness and code stubs
    plan = _as_list(state.get("questionPlan"))
    if plan:
        last_rank = -1
        order_problems: list[str] = []
        seen_stages: set[str] = set()
        bad_stages: list[str] = []
        starter_problems: list[str] = []
        for idx, raw_q in enumerate(plan):
            q = _as_dict(raw_q)
            stage = _text(q.get("stage")).lower()
            if stage not in PLAN_STAGE_ORDER:
                bad_stages.append(f"#{idx + 1} '{stage or 'missing'}'")
                continue
            seen_stages.add(stage)
            rank = PLAN_STAGE_ORDER[stage]
            if rank < last_rank:
                order_problems.append(f"#{idx + 1} {stage}")
            last_rank = max(last_rank, rank)

            q_type = _text(q.get("type")).lower()
            is_coding = stage == "coding" or q_type in {"coding", "sql"}
            if is_coding:
                starter = q.get("starterCode")
                if not isinstance(starter, str) or not starter.strip():
                    starter_problems.append(f"#{idx + 1} missing starter code")
                elif not re.search(r"\bTODO\b", starter, re.IGNORECASE):
                    starter_problems.append(f"#{idx + 1} starter code has no TODO marker")

        if bad_stages:
            checks.append(
                _check(
                    "plan_stages",
                    "Question plan stages",
                    "fail",
                    "Unknown stage(s): " + ", ".join(bad_stages),
                )
            )
        elif seen_stages != set(PLAN_STAGE_ORDER):
            missing = sorted(set(PLAN_STAGE_ORDER) - seen_stages)
            checks.append(
                _check(
                    "plan_stages",
                    "Question plan stages",
                    "fail",
                    "Plan is missing stage(s): " + ", ".join(missing),
                )
            )
        else:
            checks.append(
                _check(
                    "plan_stages",
                    "Question plan stages",
                    "pass",
                    "Plan contains introduction, technical, coding and system_design.",
                )
            )

        if order_problems:
            checks.append(
                _check(
                    "plan_order",
                    "Stage order",
                    "fail",
                    "Out-of-order questions: "
                    + ", ".join(order_problems)
                    + " (must be introduction -> technical -> coding -> system_design).",
                )
            )
        else:
            checks.append(
                _check(
                    "plan_order",
                    "Stage order",
                    "pass",
                    "Questions are ordered introduction -> technical -> coding -> system_design.",
                )
            )

        if starter_problems:
            checks.append(
                _check(
                    "coding_stubs",
                    "Coding starter stubs",
                    "fail",
                    "Starter code issues: " + "; ".join(starter_problems),
                )
            )
        else:
            checks.append(
                _check(
                    "coding_stubs",
                    "Coding starter stubs",
                    "pass",
                    "All coding/SQL questions expose TODO-only starter stubs.",
                )
            )

        # 9. Active question index/phase alignment
        try:
            index = int(state.get("currentQuestionIndex", 0))
        except (TypeError, ValueError):
            index = -1
        if index < 0 or index > len(plan):
            checks.append(
                _check(
                    "active_question",
                    "Active question",
                    "fail",
                    f"currentQuestionIndex {index} is outside plan bounds 0..{len(plan)}.",
                )
            )
        elif phase in TERMINAL_PHASES:
            checks.append(
                _check(
                    "active_question",
                    "Active question",
                    "pass",
                    f"Terminal phase '{phase}' with {len(plan)} planned questions.",
                )
            )
        elif index == len(plan):
            checks.append(
                _check(
                    "active_question",
                    "Active question",
                    "fail",
                    f"Index points past the plan while phase is still '{phase}'.",
                )
            )
        else:
            active = _as_dict(plan[index])
            active_stage = _text(active.get("stage")).lower()
            if phase in PLAN_STAGE_ORDER and active_stage and active_stage != phase:
                checks.append(
                    _check(
                        "active_question",
                        "Active question",
                        "fail",
                        f"Phase '{phase}' does not match active question stage '{active_stage}'.",
                    )
                )
            else:
                checks.append(
                    _check(
                        "active_question",
                        "Active question",
                        "pass",
                        f"Active question #{index + 1} ({active_stage or 'current'}) matches phase '{phase or 'n/a'}'.",
                    )
                )
    else:
        checks.append(
            _check(
                "question_plan",
                "Question plan",
                "warn",
                "No question plan was included in the check payload.",
            )
        )

    # 10. Optional interviewer response hygiene
    if response_text:
        problems: list[str] = []
        if len(response_text) > 1500:
            problems.append("response is unusually long (>1500 chars)")
        if "```" in response_text:
            problems.append("contains markdown code fences that TTS should not read")
        if re.search(r"\{\s*\"(?:intent|nextPhase)\"", response_text):
            problems.append("looks like raw JSON instead of spoken text")
        if "YOUR TASK THIS TURN" in response_text or "STRICT 5-STAGE" in response_text:
            problems.append("leaks internal prompt instructions")
        if problems:
            checks.append(
                _check(
                    "response",
                    "Interviewer response",
                    "warn",
                    "; ".join(problems),
                )
            )
        else:
            checks.append(
                _check(
                    "response",
                    "Interviewer response",
                    "pass",
                    "Spoken response is plain text and free of prompt/JSON leakage.",
                )
            )

    passed = sum(1 for c in checks if c["status"] == "pass")
    warned = sum(1 for c in checks if c["status"] == "warn")
    failed = sum(1 for c in checks if c["status"] == "fail")
    ok = failed == 0
    status = "fail" if not ok else ("warn" if warned else "pass")

    return {
        "ok": ok,
        "status": status,
        "summary": {
            "passed": passed,
            "warnings": warned,
            "failed": failed,
            "total": len(checks),
        },
        "checks": checks,
    }
