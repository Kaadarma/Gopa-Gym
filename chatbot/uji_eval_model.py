"""Uji banding artefak IndoBERT di holdout test set yang sama.

Split identik dengan notebook (train_test_split test_size=0.2, random_state=42,
stratify=edge dari data/Preprocess/EDA_final_dataset_clean.csv), jadi hasilnya bisa
dibandingkan langsung dengan angka baseline di README.

Pakai conda env ml-dl, dari folder chatbot/:
    python uji_eval_model.py
"""

from pathlib import Path

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import train_test_split
from transformers import AutoModelForSequenceClassification, AutoTokenizer

CANDIDATES = [
    "models/baseline/Transformers/indobert_intent",
    "models/tuned/Transformers/indobert_intent",
    "models/tuned/indobert_intent_final/checkpoint-1947",
    "models/Transformers/indobert_intent",
]

BATCH = 32
MAX_LEN = 128


def main() -> None:
    df = pd.read_csv("data/Preprocess/EDA_final_dataset_clean.csv")
    X = df["teks"]
    Y = df["intent"]
    _, X_test, _, y_test = train_test_split(
        X, Y, test_size=0.2, random_state=42, stratify=Y
    )
    print(f"holdout test: {len(X_test)} baris, {Y.nunique()} intent")

    for path in CANDIDATES:
        if not Path(path).exists():
            print(f"{path} -> MISSING, skip")
            continue
        tokenizer = AutoTokenizer.from_pretrained(path)
        model = AutoModelForSequenceClassification.from_pretrained(path)
        model.eval()

        preds = []
        with torch.no_grad():
            for i in range(0, len(X_test), BATCH):
                batch = list(X_test.iloc[i : i + BATCH])
                enc = tokenizer(
                    batch, padding=True, truncation=True, max_length=MAX_LEN,
                    return_tensors="pt",
                )
                logits = model(**enc).logits
                preds.extend(torch.argmax(logits, dim=-1).tolist())

        labels = [model.config.id2label[p] for p in preds]
        acc = accuracy_score(y_test, labels)
        f1 = f1_score(y_test, labels, average="macro", zero_division=0)
        print(f"\n{'=' * 70}\n{path}\naccuracy = {acc:.4f} | macro F1 = {f1:.4f}")
        print(classification_report(y_test, labels, zero_division=0, digits=4))


if __name__ == "__main__":
    main()
