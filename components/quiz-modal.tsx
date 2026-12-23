"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import styles from "./quiz-modal.module.css";

export function QuizModal({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => { heading.current?.focus(); }, [title]);

  return (
    <dialog ref={dialog} className={styles.modal} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header>
        <h2 ref={heading} tabIndex={-1} id={titleId}>{title}</h2>
        <button type="button" onClick={onClose}>닫기</button>
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}
