import type { AdultLife } from '../api/sessionTypes.ts';
import type { CareerPath } from '../mocks/lifeEconomy.ts';

export type LifeBackdrop = 'home' | 'school' | 'campus' | 'work' | 'park' | 'retirement';

type AdultActivity = Pick<AdultLife, 'career' | 'education'>;

const schoolStartAge = 7;

function isStudying(adult?: AdultActivity | null, mockCareer?: CareerPath) {
  return adult
    ? adult.education.status === 'IN_PROGRESS'
    : mockCareer === 'university' || mockCareer === 'college';
}

function isWorking(adult?: AdultActivity | null, mockCareer?: CareerPath) {
  return adult
    ? ['EMPLOYED', 'PROBATION', 'BUSINESS'].includes(adult.career.status)
    : mockCareer === 'work';
}

export function getLifeBackdrop(
  age: number,
  adult?: AdultActivity | null,
  mockCareer?: CareerPath,
): LifeBackdrop {
  if (!Number.isFinite(age) || age < 6) return 'home';
  if (age < 18) return 'school';

  if (adult?.career.status === 'RETIRED') return 'retirement';
  if (isStudying(adult, mockCareer)) return 'campus';
  if (isWorking(adult, mockCareer)) return 'work';
  return 'park';
}

export function getGameScene(age: number, adult?: AdultActivity | null, mockCareer?: CareerPath) {
  const automatic = age < schoolStartAge ? 'home' : getLifeBackdrop(age, adult, mockCareer);
  const options: LifeBackdrop[] = ['home'];

  if (automatic === 'school') {
    options.push('school');
  } else if (age >= 18) {
    if (isStudying(adult, mockCareer)) options.push('campus');
    if (isWorking(adult, mockCareer)) options.push('work');
    options.push('park');
    if (automatic === 'retirement') options.push('retirement');
  }

  return { automatic, options };
}
