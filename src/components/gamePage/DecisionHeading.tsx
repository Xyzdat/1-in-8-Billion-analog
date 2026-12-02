import type { ReactNode } from 'react';
import styles from './GamePage.module.scss';

type Props = {
  title: string;
  text?: string;
  important?: boolean;
  age: number;
  year: number;
  onDefer?: () => void;
  screenshotAction?: ReactNode;
};

export default function DecisionHeading({ title, text, important, age, year, onDefer, screenshotAction }: Props) {
  const date = (
    <p className={styles.game__muted}>
      {age} {age === 1 ? 'год' : age >= 2 && age <= 4 ? 'года' : 'лет'} · {year}
    </p>
  );

  return (
    <>
      <div className={styles.game__decisionHeading}>
        {important ? <span className={styles.game__important}>Важное решение</span> : date}
        <div className={styles.game__decisionActions} data-screenshot-ignore>
          {important && onDefer && (
            <button type="button" onClick={onDefer}>
              Отложить на время
            </button>
          )}
          {screenshotAction}
        </div>
      </div>
      {important && date}
      <h2 id="decision-title">{title}</h2>
      {text && <p id="decision-text">{text}</p>}
    </>
  );
}
