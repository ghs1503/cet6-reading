#!/usr/bin/env python3
"""Build static CET-6 past-paper data for the website.

Reads the curated raw JSON files in ~/workspace/cet6-zhenti-raw and writes:
  zhenti/index.json
  zhenti/<exam>-set<n>.json

The script is intentionally rerunnable and does not modify raw inputs.
2025-12 is represented by its three complete sets; writing samples and the
available translation reference from the older exam-level file are merged by
exact prompt matching.
"""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]
RAW = Path.home() / "workspace" / "cet6-zhenti-raw"
OUT = SITE / "zhenti"

EXAMS = [
    ("2026-06", "2026年6月", "sets"),
    ("2025-12", "2025年12月", "sets"),
    ("2025-06", "2025年6月", "exam"),
    ("2024-12", "2024年12月", "exam"),
    ("2024-06", "2024年6月", "exam"),
    ("2023-12", "2023年12月", "exam"),
    ("2023-06", "2023年6月", "exam"),
    ("2023-03", "2023年3月加考", "exam"),
]


def load(name: str) -> dict:
    with (RAW / name).open(encoding="utf-8") as fh:
        return json.load(fh)


def clean_text(value):
    if value is None:
        return None
    return str(value).strip()


def norm_prompt(value: str | None) -> str:
    return re.sub(r"\s+", " ", value or "").strip().lower()


def answer_map(raw: dict | None) -> dict[str, str | None]:
    return {str(k): (str(v).strip().upper() if v else None) for k, v in (raw or {}).items()}


def options_map(raw: dict | None) -> dict[str, str]:
    return {str(k).upper(): str(v).strip() for k, v in sorted((raw or {}).items())}


def normalize_reading(raw: dict) -> dict:
    cloze = raw["cloze"]
    matching = raw["matching"]
    careful = []
    for passage in raw["careful"]:
        passage_answers = answer_map(passage.get("answers"))
        questions = []
        for q in passage["questions"]:
            no = int(q["no"])
            answer = q.get("answer") or passage_answers.get(str(no))
            questions.append(
                {
                    "no": no,
                    "stem": clean_text(q.get("stem")),
                    "options": options_map(q.get("options")),
                    "answer": str(answer).strip().upper() if answer else None,
                }
            )
        careful.append({"passage": clean_text(passage["passage"]), "questions": questions})

    return {
        "cloze": {
            "passage": clean_text(cloze["passage"]),
            "options": options_map(cloze.get("options")),
            "answers": answer_map(cloze.get("answers")),
        },
        "matching": {
            "passage": clean_text(matching["passage"]),
            "statements": [
                {"no": int(s["no"]), "text": clean_text(s["text"])}
                for s in matching["statements"]
            ],
            "answers": answer_map(matching.get("answers")),
        },
        "careful": careful,
    }


def writing_item(raw: dict, label: str | None = None) -> dict:
    return {
        "label": label,
        "prompt": clean_text(raw.get("prompt")),
        "sample": clean_text(raw.get("sample")),
        "sampleUrl": raw.get("sampleUrl"),
    }


def translation_item(raw: dict, label: str | None = None) -> dict:
    return {
        "label": label or raw.get("topic"),
        "prompt": clean_text(raw.get("prompt")),
        "reference": clean_text(raw.get("reference")),
        "referenceUrl": raw.get("referenceUrl"),
    }


def parts_for(data: dict) -> list[str]:
    parts = ["writing"]
    if data.get("listening"):
        parts.append("listening")
    parts.extend(["cloze", "matching", "careful", "translation"])
    return parts


def answer_gaps(data: dict) -> list[str]:
    gaps: list[str] = []
    if data.get("listening"):
        missing = [str(q["no"]) for q in data["listening"]["questions"] if not q.get("answer")]
        if missing:
            gaps.append("听力第" + "、".join(missing) + "题答案待补")
    reading = data["reading"]
    for section, label in (("cloze", "选词填空"), ("matching", "长篇阅读")):
        missing = [no for no, ans in reading[section]["answers"].items() if not ans]
        if missing:
            gaps.append(label + "第" + "、".join(missing) + "题答案待补")
    missing = [
        str(q["no"])
        for passage in reading["careful"]
        for q in passage["questions"]
        if not q.get("answer")
    ]
    if missing:
        gaps.append("仔细阅读第" + "、".join(missing) + "题答案待补")
    return gaps


def validate(data: dict) -> None:
    reading = data["reading"]
    assert len(reading["cloze"]["options"]) == 15, data["id"] + " cloze options"
    assert len(reading["cloze"]["answers"]) == 10, data["id"] + " cloze answers"
    assert len(reading["matching"]["statements"]) == 10, data["id"] + " matching statements"
    assert len(reading["matching"]["answers"]) == 10, data["id"] + " matching answers"
    assert len(reading["careful"]) == 2, data["id"] + " careful passages"
    assert all(len(p["questions"]) == 5 for p in reading["careful"]), data["id"] + " careful questions"
    if data.get("listening"):
        assert len(data["listening"]["questions"]) == 25, data["id"] + " listening questions"


def build_exam_level(exam_id: str, label: str) -> dict:
    raw = load(f"{exam_id}.json")
    writing = [
        writing_item(item, f"写作题 {item.get('set', i + 1)}")
        for i, item in enumerate(raw["writing"])
    ]
    if raw.get("translations_all"):
        translation = [
            translation_item(item, item.get("topic") or f"翻译题 {item.get('set', i + 1)}")
            for i, item in enumerate(raw["translations_all"])
        ]
    else:
        translation = [translation_item(raw["translation"])]

    data = {
        "id": f"{exam_id}-set1",
        "exam": exam_id,
        "examLabel": label,
        "set": 1,
        "setLabel": "阅读第1套 · 写作3题",
        "writing": {"items": writing},
        "listening": None,
        "reading": normalize_reading(raw["reading"]),
        "translation": {"items": translation},
        "sourceNote": "阅读1套、写作3题、翻译" + ("3题" if len(translation) == 3 else "1题") + "；听力题目未收录",
    }
    data["parts"] = parts_for(data)
    data["answerGaps"] = answer_gaps(data)
    validate(data)
    return data


def build_complete_set(exam_id: str, label: str, set_no: int, supplement: dict | None) -> dict:
    raw = load(f"{exam_id}-set{set_no}.json")
    writing = writing_item(raw["writing"])
    translation = translation_item(raw["translation"])

    if supplement:
        samples = {
            norm_prompt(item.get("prompt")): item.get("sample")
            for item in supplement.get("writing", [])
            if item.get("sample")
        }
        if not writing["sample"]:
            writing["sample"] = clean_text(samples.get(norm_prompt(writing["prompt"])))
        old_translation = supplement.get("translation") or {}
        if not translation["reference"] and norm_prompt(translation["prompt"]) == norm_prompt(
            old_translation.get("prompt")
        ):
            translation["reference"] = clean_text(old_translation.get("reference"))

    listening_raw = raw["listening"]
    answers = answer_map(listening_raw.get("answers"))
    questions = []
    for q in listening_raw["questions"]:
        no = int(q["no"])
        answer = q.get("answer") or answers.get(str(no))
        questions.append(
            {
                "no": no,
                "options": options_map(q.get("options")),
                "answer": str(answer).strip().upper() if answer else None,
            }
        )

    data = {
        "id": f"{exam_id}-set{set_no}",
        "exam": exam_id,
        "examLabel": label,
        "set": set_no,
        "setLabel": f"第{set_no}套",
        "writing": {"items": [writing]},
        "listening": {
            "audioUrl": raw.get("listeningAudioUrl"),
            "audioNote": raw.get("listeningAudioNote"),
            "sharedWithSet": listening_raw.get("shared_with_set"),
            "questions": questions,
        },
        "reading": normalize_reading(raw["reading"]),
        "translation": {"items": [translation]},
        "sourceNote": "整套真题（含听力题目，音频在懒笔记外部站点播放）",
    }
    data["parts"] = parts_for(data)
    data["answerGaps"] = answer_gaps(data)
    validate(data)
    return data


def main() -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    index = {"exams": []}
    supplement_2025_12 = load("2025-12.json")

    for exam_id, label, kind in EXAMS:
        if kind == "sets":
            supplement = supplement_2025_12 if exam_id == "2025-12" else None
            sets = [build_complete_set(exam_id, label, n, supplement) for n in (1, 2, 3)]
        else:
            sets = [build_exam_level(exam_id, label)]

        exam_entry = {"id": exam_id, "label": label, "sets": []}
        for data in sets:
            filename = f"{data['id']}.json"
            with (OUT / filename).open("w", encoding="utf-8") as fh:
                json.dump(data, fh, ensure_ascii=False, indent=2)
                fh.write("\n")
            exam_entry["sets"].append(
                {
                    "id": data["id"],
                    "set": data["set"],
                    "label": data["setLabel"],
                    "file": f"zhenti/{filename}",
                    "parts": data["parts"],
                    "hasListening": bool(data.get("listening")),
                    "writingCount": len(data["writing"]["items"]),
                    "translationCount": len(data["translation"]["items"]),
                    "sourceNote": data["sourceNote"],
                    "answerGaps": data["answerGaps"],
                }
            )
        index["exams"].append(exam_entry)

    with (OUT / "index.json").open("w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, indent=2)
        fh.write("\n")

    total_sets = sum(len(exam["sets"]) for exam in index["exams"])
    print(f"Wrote {len(index['exams'])} exams / {total_sets} sets to {OUT}")
    for exam in index["exams"]:
        print(exam["label"], [s["id"] for s in exam["sets"]])


if __name__ == "__main__":
    main()
