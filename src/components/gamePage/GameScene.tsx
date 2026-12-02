import { useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { getGameScene } from '../../game/lifeBackdrop';
import type { LifeBackdrop } from '../../game/lifeBackdrop';
import type { CareerPath } from '../../mocks/lifeEconomy';
import FamilyScene from './FamilyScene';
import type { FamilySceneProps } from './FamilyScene';
import styles from './GameScene.module.scss';

const hintTime = 7000;
const labels: Record<LifeBackdrop, string> = {
  home: 'Дом',
  school: 'Школа',
  campus: 'Место учёбы',
  work: 'Работа',
  park: 'Прогулка',
  retirement: 'Отдых',
};

type Props = Omit<FamilySceneProps, 'backdrop' | 'skinTones'> & {
  mockCareer?: CareerPath;
};

export default function GameScene({ mockCareer, ...scene }: Props) {
  const { automatic, options } = getGameScene(scene.age, scene.adult, mockCareer);
  const ownsHouse = scene.property?.includes('house');
  const [selection, setSelection] = useState<{
    automatic: LifeBackdrop;
    backdrop: LifeBackdrop;
    ownsHouse: boolean | undefined;
  }>({
    automatic,
    backdrop: automatic,
    ownsHouse,
  });
  const [open, setOpen] = useState(false);
  const [hintDismissed, setHintDismissed] = useState(false);
  const controls = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const hintId = useId();
  const showHint = options.includes('school') && !hintDismissed;
  const keepSelection = selection.automatic === automatic && options.includes(selection.backdrop);
  const housePurchased = selection.ownsHouse === false && ownsHouse;
  const backdrop = housePurchased ? 'home' : keepSelection ? selection.backdrop : automatic;

  if (!keepSelection || selection.ownsHouse !== ownsHouse) {
    setSelection({ automatic, backdrop, ownsHouse });
  }

  useEffect(() => {
    if (!showHint) return;
    const timer = window.setTimeout(() => setHintDismissed(true), hintTime);
    return () => window.clearTimeout(timer);
  }, [showHint]);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: Event) {
      if (event.target instanceof Node && !controls.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
    };
  }, [open]);

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  return (
    <div className={styles.gameScene}>
      <FamilyScene
        {...scene}
        backdrop={backdrop}
      />
      <div
        ref={controls}
        className={styles.gameScene__controls}
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') {
            event.stopPropagation();
            closeMenu();
          }
        }}
      >
        {showHint && !open && (
          <span id={hintId} className={styles.gameScene__hint} role="status">
            Можно поменять окружение
          </span>
        )}
        <button
          ref={trigger}
          type="button"
          className={styles.gameScene__trigger}
          aria-label={open ? 'Закрыть выбор окружения' : 'Выбрать окружение'}
          aria-expanded={open}
          aria-controls={panelId}
          aria-describedby={showHint && !open ? hintId : undefined}
          onClick={() => {
            if (showHint) setHintDismissed(true);
            setOpen(!open);
          }}
        >
          <span className={styles.gameScene__icon} aria-hidden="true">
            <span className={styles.gameScene__line} />
            <span className={styles.gameScene__line} />
            <span className={styles.gameScene__line} />
          </span>
        </button>
        <div
          id={panelId}
          className={styles.gameScene__options}
          role="group"
          aria-label="Окружение"
          inert={!open}
        >
          {options.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.gameScene__option}
              aria-pressed={option === backdrop}
              onClick={() => {
                setSelection({ automatic, backdrop: option, ownsHouse });
                closeMenu();
              }}
            >
              {labels[option]}
              {option === backdrop && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
