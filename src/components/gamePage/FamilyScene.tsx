import { useEffect, useMemo } from 'react';
import type { Ref } from 'react';
import { buildFamilyScene, familySceneSize } from '../../game/familyScene';
import type { FamilySceneInput } from '../../game/familyScene';
import { familySpriteLayers } from '../../data/familySpriteLayers';
import { getFamilyAgeColors } from '../../game/familyAppearance';
import { useFamilySkinMemory } from '../../game/useFamilySkinMemory';
import type { LifeBackdrop } from '../../game/lifeBackdrop';
import type { SceneProperty } from '../../game/propertyScene';
import homeBackground from '../../assets/birth-scene/pixel-prototype/background.png';
import schoolBackground from '../../assets/life-backgrounds/school.jpg';
import campusBackground from '../../assets/life-backgrounds/campus.jpg';
import workBackground from '../../assets/life-backgrounds/work.jpg';
import parkBackground from '../../assets/life-backgrounds/park.jpg';
import retirementBackground from '../../assets/life-backgrounds/retirement.jpg';
import houseBackground from '../../assets/life-backgrounds/property/house-yard.png';
import bicycle from '../../assets/life-backgrounds/property/bicycle.png';
import motorcycle from '../../assets/life-backgrounds/property/motorcycle.png';
import laptop from '../../assets/life-backgrounds/property/laptop.png';
import styles from './FamilyScene.module.scss';

const backgrounds: Record<LifeBackdrop, { image: string; label: string }> = {
  home: { image: homeBackground, label: 'Семья' },
  school: { image: schoolBackground, label: 'Школьный класс' },
  campus: { image: campusBackground, label: 'Учебная библиотека' },
  work: { image: workBackground, label: 'Рабочее помещение' },
  park: { image: parkBackground, label: 'Прогулка в парке' },
  retirement: { image: retirementBackground, label: 'Отдых на садовой террасе' },
};

const house = { image: houseBackground, label: 'Загородный дом' };
const objects = [
  { id: 'bicycle', label: 'Велосипед', image: bicycle, x: 25, y: 101, width: 42, height: 26 },
  { id: 'motorcycle', label: 'Мотоцикл', image: motorcycle, x: 185, y: 98, width: 48, height: 29 },
  { id: 'laptop', label: 'Ноутбук', image: laptop, x: 149, y: 98, width: 30, height: 29 },
] as const;

export type FamilySceneProps = FamilySceneInput & {
  sceneRef?: Ref<SVGSVGElement>;
  property?: readonly SceneProperty[];
};

function FamilyAgeDetails({ elder, nativeLeft, shade }: { elder: boolean; nativeLeft: boolean; shade: string }) {
  return (
    <path
      data-age-details
      d={elder ? 'M15 15h2v1h-2z M18 10h2v1h-2z M19 16h1v1h-1z' : 'M15 15h2v1h-2z'}
      transform={nativeLeft ? 'translate(28 0) scale(-1 1)' : undefined}
      fill={shade}
      fillOpacity={elder ? 0.85 : 0.65}
    />
  );
}

export default function FamilyScene({
  settings, age, family, birth, mock, sessionId, countryCode, adult, backdrop = 'home', sceneRef, property,
}: FamilySceneProps) {
  const { name, gender, family: familyType, siblings, country } = settings;
  const { tones, remember } = useFamilySkinMemory(sessionId);
  const people = useMemo(() => buildFamilyScene({
    settings: { name, gender, family: familyType, siblings, country },
    age,
    family,
    birth,
    mock,
    sessionId,
    countryCode,
    adult,
    backdrop,
    skinTones: tones,
  }), [name, gender, familyType, siblings, country, age, family, birth, mock, sessionId, countryCode, adult, backdrop, tones]);

  useEffect(() => {
    remember(Object.fromEntries(people.map((person) => [person.id, person.appearance.skinId])));
  }, [people, remember]);

  const ownHome = backdrop === 'home' && property?.includes('house');
  const background = ownHome ? house : backgrounds[backdrop];
  const belongings = backdrop === 'home' ? objects.filter((object) => property?.includes(object.id)) : [];
  const sceneLabels = [...people.map((person) => person.label), ...belongings.map((item) => item.label)];

  return (
    <svg
      ref={sceneRef}
      className={styles.familyScene}
      viewBox={`0 0 ${familySceneSize.width} ${familySceneSize.height}`}
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`${background.label}: ${sceneLabels.join(', ')}`}
      data-life-backdrop={backdrop}
    >
      <image
        href={background.image}
        data-scene-property={ownHome ? 'house' : undefined}
        width={familySceneSize.width}
        height={familySceneSize.height}
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      />
      {people.map((person) => {
        const { width, height, layers } = familySpriteLayers[person.sprite];
        const colors = getFamilyAgeColors(person.appearance.colors, person.ageStage);
        const hasAgeDetails = person.ageStage === 'senior' || person.ageStage === 'elder';

        return (
          <g
            key={person.id}
            className={styles.familyScene__person}
            data-person-id={person.id}
            data-sprite={person.sprite}
            data-appearance-id={person.appearance.id}
            data-age-stage={person.ageStage}
            transform={person.flip
              ? `translate(${person.x + person.width} ${person.y}) scale(-1 1)`
              : `translate(${person.x} ${person.y})`}
          >
            <title>{person.label}</title>
            <g
              transform={`scale(${person.width / width} ${person.height / height})`}
              aria-hidden="true"
            >
              {layers.map((layer) => (
                <path
                  key={'slot' in layer ? layer.slot : layer.color}
                  d={layer.path}
                  fill={'slot' in layer ? colors[layer.slot] : layer.color}
                />
              ))}
              {hasAgeDetails && (
                <FamilyAgeDetails
                  elder={person.ageStage === 'elder'}
                  nativeLeft={person.nativeLeft}
                  shade={colors.skinShade}
                />
              )}
            </g>
          </g>
        );
      })}
      {belongings.map(({ id, image, x, y, width, height }) => (
        <image
          key={id}
          href={image}
          x={x}
          y={y}
          width={width}
          height={height}
          data-scene-property={id}
          aria-hidden="true"
        />
      ))}
    </svg>
  );
}
