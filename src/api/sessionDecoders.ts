import type { CreateSessionRequest, GenerateLocalSessionRequest, Session, SessionSummary } from './sessionTypes.ts';
import type { BuySpendingItemRequest, Finances, SpendingShop } from './financeTypes.ts';
import type { BudgetActionRequest, BudgetDataMap, BudgetPage, BudgetSalePreview, BudgetSection } from './budgetTypes.ts';
import type { RelationshipInteractionRequest, RelationshipInteractions } from './relationshipTypes.ts';
import { supportedCountries, supportedCountryCodes } from '../data/supportedCountries.ts';

type Validator = (value: unknown) => void;

function fail(): never {
  throw new Error('Данные не соответствуют Life Backend OpenAPI 0.12.0.');
}

function object(fields: Record<string, Validator>): Validator {
  return (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      fail();
    }
    const record = value as Record<string, unknown>;
    for (const [key, validate] of Object.entries(fields)) {
      validate(record[key]);
    }
  };
}

function text(min = 0, max = Infinity): Validator {
  return (value) => {
    if (typeof value !== 'string' || value.length < min || value.length > max) {
      fail();
    }
  };
}

function integer(min = 0, max = Number.MAX_SAFE_INTEGER): Validator {
  return (value) => {
    // int64 вне safe integer требует изменения контракта на строку.
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
      fail();
    }
  };
}

function optional(validate: Validator): Validator {
  return (value) => {
    if (value !== undefined) {
      validate(value);
    }
  };
}

function nullable(validate: Validator): Validator {
  return (value) => {
    if (value !== null) {
      validate(value);
    }
  };
}

function array(validate: Validator, min = 0, max = Infinity): Validator {
  return (value) => {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
      fail();
    }
    value.forEach(validate);
  };
}

function record(validate: Validator): Validator {
  return (value) => {
    object({})(value);
    Object.values(value as Record<string, unknown>).forEach(validate);
  };
}

export function validateUuid(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    fail();
  }
}

export function validateVersion(value: number) {
  integer(1)(value);
}

const status: Validator = (value) => {
  if (value !== 'ACTIVE' && value !== 'COMPLETE') {
    fail();
  }
};

const savedAt: Validator = (value) => {
  if (typeof value !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/.test(value)
    || !Number.isFinite(Date.parse(value))) {
    fail();
  }
};

const background = object(Object.fromEntries([
  'family', 'siblings', 'pets', 'housing', 'relationships',
  'father', 'mother', 'wealth', 'religion', 'language',
].map((key) => [key, optional(nullable(text(0, 120)))])));

function enumeration(values: string[]): Validator {
  return (value) => {
    if (typeof value !== 'string' || !values.includes(value)) {
      fail();
    }
  };
}

const boolean: Validator = (value) => {
  if (typeof value !== 'boolean') {
    fail();
  }
};

const optionalCount = optional(nullable(integer()));
const optionalBoolean = optional(nullable(boolean));
const parentAtBirth = object({
  age: optionalCount,
  occupation: optional(nullable(object({ code: text(), label: nullable(text()) }))),
  alive: optionalBoolean,
  livesWithChild: optionalBoolean,
});
const birthCategory = object({ code: text(), name: nullable(text()) });
const birthDetails = object({
  placeType: optional(nullable(enumeration(['URBAN', 'RURAL']))),
  familyType: optional(nullable(enumeration(['MOTHER_AND_FATHER', 'TWO_MOTHERS', 'TWO_FATHERS']))),
  olderSiblingCount: optionalCount,
  familyIncomeQuintile: optional(nullable(integer(1, 5))),
  fatherPresent: optionalBoolean,
  mother: optional(nullable(parentAtBirth)),
  father: optional(nullable(parentAtBirth)),
  siblings: optional(nullable(array(object({
    age: optionalCount,
    sex: optional(nullable(enumeration(['FEMALE', 'MALE']))),
    older: optionalBoolean,
    livesWithChild: optionalBoolean,
  })))),
  household: optional(nullable(object({
    size: optionalCount,
    mother: optionalBoolean,
    father: optionalBoolean,
    stepfather: optionalBoolean,
    partner: optionalBoolean,
    otherSpouse: optionalBoolean,
    siblings: optionalCount,
    children: optionalCount,
    stepchildren: optionalCount,
  }))),
  homeOwned: optionalBoolean,
  electricityAtHome: optionalBoolean,
  faithCode: optional(nullable(text())),
  group: optional(nullable(birthCategory)),
  caste: optional(nullable(birthCategory)),
  disabilityCodes: optional(nullable(array(text()))),
});

const birthMeasure = object({
  value: number(),
  unit: enumeration(['probability', 'USD_CURRENT', 'years']),
  year: integer(Number.MIN_SAFE_INTEGER),
  source: text(),
  basis: enumeration(['STATISTIC', 'PROJECTION', 'GAME_SELECTION']),
  note: text(),
});
const birthDescription = object({
  value: nullable(text()),
  basis: enumeration(['GAME_ASSUMPTION', 'SAMPLED_PROXY']),
  source: text(),
  note: text(),
});
const birthFacts = object({
  countryIso3: enumeration(supportedCountryCodes),
  sex: enumeration(['MALE', 'FEMALE']),
  worldBirthProbability: birthMeasure,
  selectionProbability: birthMeasure,
  gdpPerCapita: birthMeasure,
  lifeExpectancy: birthMeasure,
  underFiveMortality: birthMeasure,
  currency: (value) => {
    if (typeof value !== 'string' || !/^[A-Z]{3}$/.test(value)) fail();
  },
  countryReligions: array(object({ code: text(), percent: number(0, 100) })),
  countryLanguages: array(object({ code: text(), percent: number(0, 100), status: nullable(text()) })),
  wealth: birthDescription,
  housing: birthDescription,
  familyRelationships: birthDescription,
  familyFaith: birthDescription,
  familyLanguage: birthDescription,
  sources: record((value) => {
    text()(value);
    try {
      new URL(value as string);
    } catch {
      fail();
    }
  }),
});

const character = object({
  name: text(1, 100),
  gender: text(1, 50),
  birthYear: integer(1, 9999),
  birthplace: object({
    countryCode: (value) => {
      if (typeof value !== 'string' || !/^[A-Z]{2}$/.test(value)) {
        fail();
      }
    },
    country: text(1, 100),
    region: optional(nullable(text(0, 100))),
    city: optional(nullable(text(0, 100))),
  }),
  background: optional(nullable(background)),
  birthDetails: optional(nullable(birthDetails)),
  birthFacts: optional(nullable(birthFacts)),
});

const startingStats = {
  health: integer(0, 100),
  intelligence: integer(0, 100),
  appearance: integer(0, 100),
};

const sessionStats = object({
  ...startingStats,
  appearance: nullable(integer(0, 100)),
  happiness: integer(0, 100),
  relationships: integer(0, 100),
  aura: nullable(integer(-100, 100)),
});

const summaryFields = {
  id: validateUuid,
  age: integer(),
  status,
  savedAt,
  provider: (value: unknown) => {
    if (value !== 'local' && value !== '1in8b') {
      fail();
    }
  },
};

const adultScore = integer(0, 100);
const adultInteger = integer(Number.MIN_SAFE_INTEGER);
const adultTraits = object({
  diligence: adultScore, sociability: adultScore, openness: adultScore, resilience: adultScore,
});
const adult = object({
  modelVersion: enumeration(['adult-1']),
  ageStage: enumeration(['EARLY_ADULT', 'MIDDLE_ADULT', 'LATE_CAREER', 'LATER_LIFE']),
  currency: enumeration(['RUB']),
  traits: adultTraits,
  education: object({
    level: text(), field: nullable(text()), startedMonth: nullable(adultInteger),
    completesMonth: nullable(adultInteger), status: text(),
  }),
  career: object({
    status: enumeration(['UNEMPLOYED', 'PROBATION', 'EMPLOYED', 'BUSINESS', 'RETIRED']),
    occupation: nullable(text()), industry: nullable(text()), employer: nullable(text()),
    position: nullable(text()), monthlyPay: number(), beganMonth: adultInteger,
    experienceMonths: integer(), qualification: integer(), satisfaction: adultScore,
    stability: adultScore, risk: adultScore, monthlyPension: number(),
    history: array(object({
      id: text(), occupation: text(), employer: text(), beganMonth: adultInteger,
      endedMonth: nullable(adultInteger), endReason: nullable(text()),
    })),
  }),
  partnership: nullable(object({
    partnerId: text(), status: enumeration(['DATING', 'COHABITING', 'MARRIED', 'SEPARATED', 'DIVORCED', 'WIDOWED']),
    beganMonth: adultInteger, cohabiting: boolean, satisfaction: adultScore,
    conflict: adultScore, milestones: array(text()),
  })),
  npcs: record(object({
    id: text(), traits: adultTraits, education: text(), occupation: nullable(text()),
    monthlyIncome: number(), health: adultScore, maritalStatus: text(),
    partnerId: nullable(text()), countryIso2: text(), parentIds: array(text()),
  })),
  healthConditions: array(object({
    id: text(), kind: enumeration(['INJURY', 'HEALTH_CONDITION']), onsetMonth: adultInteger,
    severity: adultScore, stage: enumeration(['ACTIVE', 'CHRONIC', 'RECOVERED']),
    treatment: enumeration(['REST', 'SUPERVISED']), reviewMonth: adultInteger,
    endedMonth: nullable(adultInteger), chronic: boolean, workCapacity: adultScore,
  })),
  debts: array(object({
    id: text(), kind: enumeration(['PERSONAL', 'MORTGAGE']), principal: number(),
    annualBasisPoints: adultInteger, monthlyPayment: number(), missedPayments: integer(),
  })),
  assets: array(object({
    id: text(), kind: enumeration(['PROPERTY', 'INVESTMENT']), title: text(),
    value: number(), ownershipPercent: adultScore, purchaseId: nullable(text()),
  })),
  stories: array(object({
    id: text(), template: text(), stage: text(), status: enumeration(['ACTIVE', 'COMPLETED', 'CANCELLED']),
    beganMonth: adultInteger, endedMonth: nullable(adultInteger), participants: array(text()),
  })),
  memories: array(object({
    id: text(), month: adultInteger, kind: text(), personId: nullable(text()), text: text(),
  })),
  housing: text(), assumptions: array(text()),
});

const highlightOption = object({ id: text(), label: text() });
const eventLink = object({
  sourceId: text(),
  templateId: text(),
  domain: text(),
  phase: enumeration(['OFFER', 'DECISION', 'OUTCOME', 'CANCELLED']),
  month: integer(),
  decisionId: nullable(text()),
  optionId: nullable(text()),
  optionLabel: nullable(text()),
  action: nullable(text()),
  offeredOptions: array(highlightOption),
  participantIds: array(text()),
  relatedSourceIds: array(text()),
});
const highlights = object({
  modelVersion: enumeration(['life-highlights-1']),
  status: enumeration(['LIVE', 'FINAL']),
  currency: enumeration(['RUB']),
  trackedFromMonth: integer(),
  partialHistory: boolean,
  evaluatedThroughMonth: integer(),
  finalizedAtMonth: nullable(integer()),
  decisionCount: integer(),
  candidateCount: integer(),
  slides: array(object({
    id: text(),
    templateId: text(),
    domain: text(),
    month: integer(),
    age: integer(),
    title: text(),
    importance: integer(0, 100),
    reasons: array(object({ code: text(), points: integer(), text: text() })),
    decisions: array(object({
      id: text(), month: integer(), age: integer(), title: text(),
      prompt: nullable(text()), optionId: text(), optionLabel: text(),
      offeredOptions: array(highlightOption), participantIds: array(text()),
      historyEventId: text(), result: text(),
      statChanges: record(integer(Number.MIN_SAFE_INTEGER)),
      closenessChanges: record(integer(Number.MIN_SAFE_INTEGER)),
      balanceChange: nullable(number()),
    }), 1),
    evidence: array(object({
      id: text(), month: integer(), kind: text(),
      relation: enumeration(['DIRECT', 'SAME_STORY', 'EXPLICIT_DEPENDENCY', 'TRACKED_ENTITY']),
      text: text(), historyEventId: nullable(text()),
    })),
    revisions: array(object({
      month: integer(), previousScore: integer(0, 100), score: integer(0, 100),
      reasonCodes: array(text()),
    })),
  }), 0, 12),
});

const optionEffects = object({
  scope: enumeration(['IMMEDIATE']),
  stats: (value) => {
    const fields = {
      health: optional(integer(-100, 100)),
      happiness: optional(integer(-100, 100)),
      intelligence: optional(integer(-100, 100)),
      relationships: optional(integer(-100, 100)),
      appearance: optional(integer(-100, 100)),
      aura: optional(integer(-200, 200)),
    };
    object(fields)(value);
    if (Object.keys(value as Record<string, unknown>).some((key) => !Object.hasOwn(fields, key))) fail();
  },
  closeness: record(integer(-100, 100)),
});

export const validateFocusId = enumeration(['balanced', 'learning', 'friends', 'home', 'health', 'creativity', 'rest', 'work']);
const focusDeltaMap = record(integer(Number.MIN_SAFE_INTEGER));
const focusDeltas = { stats: focusDeltaMap, skills: focusDeltaMap, closeness: focusDeltaMap };
const yearlyFocus = object({
  modelVersion: enumeration(['year-focus-1']),
  year: integer(),
  selectedId: validateFocusId,
  changedMonth: integer(),
  canChange: boolean,
  context: text(),
  options: array(object({
    id: validateFocusId,
    title: text(),
    description: text(),
    available: boolean,
    reason: nullable(text()),
    effects: object({ periodMonths: integer(12, 12), ...focusDeltas }),
    matchingEventWeightMultiplier: (value) => {
      if (value !== 1 && value !== 3) fail();
    },
  })),
  lastApplied: nullable(object({ focusId: validateFocusId, month: integer(), ...focusDeltas })),
});

const session = object({
  budgetAction: optional(nullable(object({
    status: enumeration(['APPLIED', 'DECLINED']),
    code: text(), message: text(), month: integer(), currency: enumeration(['RUB']),
    periodMonths: nullable(integer()), amounts: record(number()),
  }))),
  id: validateUuid,
  character,
  version: integer(1),
  savedAt,
  provider: summaryFields.provider,
  highlights: optional(nullable(highlights)),
  simulation: optional(nullable(object({
    adult: optional(nullable(adult)),
    yearlyFocus: optional(nullable(yearlyFocus)),
    engineVersion: text(),
    statisticsRelease: text(),
    statisticsYear: integer(Number.MIN_SAFE_INTEGER),
    elapsedMonths: integer(),
    monthOfYear: integer(0, 11),
    stepMonths: integer(2, 2),
    death: optional(nullable(object({
      elapsedMonths: integer(),
      age: integer(),
      cause: enumeration(['UNSPECIFIED']),
      model: enumeration(['UN_WPP_2024_QX']),
      note: text(),
      causeDetails: optional(nullable(object({
        code: enumeration([
          'PERINATAL_COMPLICATIONS', 'CONGENITAL_CONDITION', 'RESPIRATORY_INFECTION',
          'SEVERE_INFECTION', 'ACCIDENT', 'HEART_ATTACK', 'STROKE', 'CANCER',
          'ACUTE_DISEASE_COMPLICATIONS', 'CHRONIC_DISEASE_COMPLICATIONS', 'INJURY_COMPLICATIONS',
        ]),
        label: text(),
        model: enumeration(['death-causes-1']),
        basis: enumeration(['GAME_ASSUMPTION']),
        conditionId: nullable(text()),
      }))),
    }))),
    family: array(object({
      id: text(),
      role: text(),
      name: text(),
      age: integer(),
      alive: boolean,
      closeness: integer(0, 100),
      trust: integer(0, 100),
      sex: optional(nullable(enumeration(['MALE', 'FEMALE']))),
      occupation: optional(nullable(text())),
      contact: optional(nullable(object({
        status: enumeration(['IN_TOUCH', 'RARE_CONTACT', 'NO_CONTACT']),
        trackedSinceMonth: integer(),
        lastContactMonth: nullable(integer()),
        statusSinceMonth: integer(),
        reason: enumeration(['INITIALIZED', 'INTERACTION', 'HOUSEHOLD', 'TIME_APART', 'PLAYER_CHOICE', 'RECONNECTED']),
      }))),
    })),
    skills: record(integer(0, 100)),
    assumptions: array(text()),
  }))),
  state: object({
    age: integer(),
    status,
    stats: sessionStats,
    pendingDecision: nullable(object({
      id: text(),
      title: text(),
      important: optional(nullable(boolean)),
      description: optional(nullable(text())),
      options: array(object({
        id: text(0, 80),
        label: text(),
        description: optional(nullable(text())),
        effects: optional(nullable(optionEffects)),
      })),
    })),
    history: array(object({
      id: text(),
      age: integer(),
      title: text(),
      text: text(),
      importance: optional(nullable(integer(0, 100))),
      importanceSource: optional(nullable(enumeration(['LIFE_STORY', 'EVENT_RULE']))),
      link: optional(nullable(eventLink)),
      consequences: optional(nullable(object({
        aura: integer(-200, 200),
        closeness: record(integer(-100, 100)),
        stats: optional(nullable(object({
          health: optional(integer(-100, 100)),
          happiness: optional(integer(-100, 100)),
          intelligence: optional(integer(-100, 100)),
          relationships: optional(integer(-100, 100)),
          appearance: optional(integer(-100, 100)),
          aura: optional(integer(-200, 200)),
        }))),
      }))),
    })),
  }),
});

export function decodeSession(data: unknown): Session {
  session(data);
  return data as Session;
}

export function decodeSessionList(data: unknown): SessionSummary[] {
  array(object({ ...summaryFields, name: text() }))(data);
  return data as SessionSummary[];
}

export function validateCreateSession(data: unknown): asserts data is CreateSessionRequest {
  object({ character, startingStats: object(startingStats) })(data);
}

export function validateGenerateLocalSession(data: unknown): asserts data is GenerateLocalSessionRequest {
  object({
    countryIso3: optional(enumeration(supportedCountryCodes)),
    birthYear: optional(integer(2023, 2026)),
  })(data);
}

export function validateCharacterChanges(data: unknown) {
  const score = optional(nullable(integer(0, 100)));
  const label = (max: number) => (value: unknown) => {
    text(1, max)(value);
    if (!(value as string).trim()) fail();
  };
  const member = strictObject({
    id: optional(nullable(label(80))),
    role: enumeration(['mother', 'father', 'brother', 'sister']),
    name: label(100),
    ageAtBirth: integer(0, 80),
    occupation: optional(nullable(text(0, 100))),
    closeness: score,
    trust: score,
  });
  strictObject({
    name: optional(nullable(label(100))),
    sex: optional(nullable(enumeration(['FEMALE', 'MALE']))),
    birthYear: optional(nullable(integer(2023, 2026))),
    stats: optional(nullable(strictObject({
      health: score,
      intelligence: score,
      appearance: score,
      happiness: score,
      relationships: score,
      aura: optional(nullable(integer(-100, 100))),
    }))),
    birthplace: optional(nullable(strictObject({
      countryCode: optional(nullable(enumeration(supportedCountries.map(({ iso2 }) => iso2)))),
      region: optional(nullable(text(0, 100))),
      city: optional(nullable(text(0, 100))),
      placeType: optional(nullable(enumeration(['URBAN', 'RURAL']))),
    }))),
    family: optional(nullable(strictObject({
      incomeQuintile: optional(nullable(integer(1, 5))),
      housing: optional(nullable(label(120))),
      relationships: optional(nullable(label(120))),
      religion: optional(nullable(label(120))),
      language: optional(nullable(label(120))),
      members: optional(nullable(array(member, 0, 12))),
    }))),
  })(data);
  // Empty strings clear city/region; an empty members array clears the family.
  const hasValue = (value: unknown): boolean => value != null && (
    typeof value !== 'object' || Array.isArray(value)
    || Object.values(value).some(hasValue)
  );
  if (!hasValue(data)) fail();
}

function strictObject(fields: Record<string, Validator>): Validator {
  return (value) => {
    object(fields)(value);
    if (Object.keys(value as object).some((key) => !Object.hasOwn(fields, key))) fail();
  };
}

export function decodeEmpty(data: unknown): void {
  if (data !== undefined) {
    fail();
  }
}

export function decodeHealth(data: unknown): { status: 'UP' } {
  object({ status: (value) => {
    if (value !== 'UP') {
      fail();
    }
  } })(data);
  return data as { status: 'UP' };
}

function number(min = -Infinity, max = Infinity): Validator {
  return (value) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      fail();
    }
  };
}

const spendingLocation = object({
  countryCode: (value) => {
    if (typeof value !== 'string' || !/^[A-Z]{2}$/.test(value)) fail();
  },
  country: text(),
  city: nullable(text()),
});
const spendingOffer = object({
  id: text(),
  title: text(),
  description: nullable(text()),
  icon: nullable(text()),
  price: number(0),
  yearlyCost: nullable(number(0)),
  durationMonths: nullable(integer(1)),
  minAge: nullable(integer()),
  effects: nullable(object(Object.fromEntries([
    'health', 'happiness', 'intelligence', 'relationships', 'appearance',
  ].map((key) => [key, optional(nullable(integer(Number.MIN_SAFE_INTEGER)))])))),
  location: nullable(spendingLocation),
  purchasable: boolean,
  unavailableReason: nullable(text()),
  balanceAfterPurchase: nullable(number(0)),
});
const spendingCategory = object({
  id: enumeration(['relationships', 'property', 'health', 'hobby', 'appearance', 'pets', 'education', 'city', 'country', 'provider']),
  groupId: text(),
  groupTitle: text(),
  title: text(),
  actionTitle: nullable(text()),
  description: nullable(text()),
  icon: nullable(text()),
  minAge: nullable(integer()),
  priceFrom: nullable(number(0)),
  actions: array(spendingOffer),
});
const financeVersion = {
  version: integer(1),
  age: integer(),
  currency: enumeration(['RUB', 'PPP_USD']),
};

export function decodeFinances(data: unknown): Finances {
  object({
    ...financeVersion,
    summary: object({
      income: nullable(number()),
      expenses: nullable(number()),
      periodMonths: nullable(integer(Number.MIN_SAFE_INTEGER)),
      savings: nullable(number()),
      debt: nullable(number()),
      availableBalance: nullable(number()),
      netWorth: nullable(number()),
      occupation: nullable(text()),
      depositRateBasisPoints: nullable(integer(Number.MIN_SAFE_INTEGER)),
      asOfAge: nullable(integer(Number.MIN_SAFE_INTEGER)),
    }),
    ledger: nullable(array(object({
      id: text(), month: integer(),
      kind: enumeration(['BUDGET', 'PURCHASE', 'UPKEEP', 'INTEREST']),
      flow: optional(nullable(enumeration(['OPERATING', 'FINANCING']))),
      sourceId: optional(nullable(text())),
      categoryId: optional(nullable(text())),
      relatedId: optional(nullable(text())),
      title: text(), income: number(0), expense: number(0),
    }))),
    purchases: nullable(array(object({
      id: validateUuid, month: integer(), categoryId: text(), itemId: text(),
      title: text(), icon: nullable(text()), price: number(0), yearlyCost: nullable(number(0)),
      durationMonths: nullable(integer(1)), petName: nullable(text()),
      status: enumeration(['PURCHASED', 'IN_PROGRESS', 'COMPLETED', 'SOLD']),
      location: nullable(spendingLocation),
    }))),
    categories: array(spendingCategory),
    location: nullable(spendingLocation),
  })(data);
  return data as Finances;
}

export function decodeSpendingShop(data: unknown): SpendingShop {
  object({
    ...financeVersion,
    category: spendingCategory,
    heading: text(), description: text(), confirmLabel: nullable(text()),
    availableBalance: nullable(number()), stats: sessionStats,
    suggestedPetNames: array(text()), offers: array(spendingOffer),
  })(data);
  return data as SpendingShop;
}

export function validatePurchase(data: unknown): asserts data is BuySpendingItemRequest {
  object({
    expectedVersion: integer(1), categoryId: text(1, 40), itemId: text(1, 80),
    petName: optional(nullable(text(0, 40))),
  })(data);
  const request = data as BuySpendingItemRequest;
  if (Object.keys(request).some((key) => !['expectedVersion', 'categoryId', 'itemId', 'petName'].includes(key))
    || !request.categoryId.trim() || !request.itemId.trim()
    || (request.categoryId === 'pets'
      ? !request.petName?.trim()
      : request.petName != null)
    || (request.petName != null && /\p{Cc}/u.test(request.petName))) {
    fail();
  }
}

const budgetAvailability = { available: boolean, reason: nullable(text()) };
const budgetLine = object({ id: text(), title: text(), amount: number() });
const budgetEmployment = object({
  id: text(), title: text(), status: text(), basePay: number(), periodMonths: integer(1, 1),
  hoursPerWeek: nullable(integer()), schedule: nullable(text()), currentTenureMonths: integer(),
  totalExperienceMonths: integer(), workCapacityPercent: integer(0, 100), expectedPay: nullable(number()),
  actualIncome: nullable(number()), actualPeriodMonths: integer(12, 12),
});
const budgetBusinessResult = object({
  id: text(), title: text(), revenue: nullable(number()), costs: nullable(number()),
  net: nullable(number()), grossBreakdownKnown: boolean,
});
const budgetStorage = object({
  selectedId: text(), amount: number(), actualReturn: number(), basis: text(),
});
const budgetForecast = object({
  months: integer(2, 2), balance: number(), available: number(), expectedIncome: number(),
  requiredPayments: number(), projectedBalance: number(), deficit: number(), assumption: text(),
});
const budgetJobs = object({
  offers: array(object({
    id: text(), title: text(), basePay: number(), periodMonths: integer(1, 1), hoursPerWeek: integer(),
    schedule: text(), education: text(), minQualification: integer(), minExperienceMonths: integer(),
    noExperience: boolean, experienceMatch: boolean, ...budgetAvailability,
  })),
  raiseGrounds: array(object({
    id: enumeration(['results', 'tenure', 'responsibility']), currentPay: number(), proposedPay: number(),
    extraHours: integer(), guaranteed: (value) => { if (value !== false) fail(); }, ...budgetAvailability,
  })),
  current: nullable(budgetEmployment), canQuit: boolean, quitReason: nullable(text()),
});
const budgetPages: Record<BudgetSection, Validator> = {
  income: object({
    total: number(), monthlyAverage: number(), sources: array(budgetLine),
    primary: nullable(budgetEmployment), secondary: nullable(budgetEmployment),
    business: nullable(budgetBusinessResult), storage: budgetStorage,
  }),
  expenses: object({
    total: number(), monthlyAverage: number(), categories: array(budgetLine), forecast: budgetForecast,
    obligations: array(object({
      id: text(), title: text(), type: text(), principal: number(), annualBasisPoints: integer(),
      nextMonthlyInterest: number(), plannedPrincipalPayment: number(),
      scheduledMonthsRemaining: nullable(integer()), assetId: nullable(text()),
    })),
  }),
  jobs: budgetJobs,
  'side-jobs': budgetJobs,
  businesses: object({
    current: nullable(budgetBusinessResult), compatibility: text(),
    offers: array(object({
      id: text(), title: text(), investment: number(), currentNetTarget: number(),
      periodMonths: integer(1, 1), risk: integer(0, 100), expectation: text(), ...budgetAvailability,
    })),
  }),
  strategies: object({
    selectedId: text(), current: budgetStorage,
    options: array(object({
      id: enumeration(['cash', 'deposit', 'bonds', 'balanced-fund', 'equity-fund', 'world-index', 'trading']),
      title: text(), description: text(), risk: text(), annualBasisPoints: nullable(integer()),
      ...budgetAvailability,
    })),
  }),
  assets: object({
    assets: array(object({
      id: text(), title: text(), kind: text(), ownershipPercent: integer(0, 100), salePrice: number(),
      debtIds: array(text()), ...budgetAvailability,
    })),
    sales: array(object({
      assetId: text(), title: text(), month: integer(), proceeds: number(), debtRepaid: number(), net: number(),
    })),
  }),
};

function validateBudgetPage(data: unknown, validate: Validator) {
  object({
    version: integer(1), currency: nullable(enumeration(['RUB'])),
    periodMonths: nullable(integer(12, 12)), ...budgetAvailability, data: nullable(validate),
  })(data);
}

export function decodeBudgetPage<K extends BudgetSection>(data: unknown, section: K): BudgetPage<BudgetDataMap[K]> {
  if (!Object.hasOwn(budgetPages, section)) fail();
  validateBudgetPage(data, budgetPages[section]);
  return data as BudgetPage<BudgetDataMap[K]>;
}

export function decodeBudgetSalePreview(data: unknown): BudgetPage<BudgetSalePreview> {
  validateBudgetPage(data, object({
    assetId: text(), title: text(), salePrice: number(), debtPayoff: number(), net: number(),
    balanceAfterSale: number(), obligationIds: array(text()), yearlyUpkeepStopped: number(),
    rentalIncomeStopped: nullable(number()), rentalModelled: boolean, forecast: nullable(budgetForecast),
    priceRule: text(), ...budgetAvailability,
  }));
  return data as BudgetPage<BudgetSalePreview>;
}

export function validateBudgetAction(data: unknown): asserts data is BudgetActionRequest {
  strictObject({
    expectedVersion: integer(1),
    action: enumeration(['APPLY_JOB', 'REQUEST_RAISE', 'QUIT_JOB', 'TAKE_SIDE_JOB',
      'QUIT_SIDE_JOB', 'OPEN_BUSINESS', 'SET_STRATEGY', 'SELL_ASSET']),
    optionId: text(1, 100),
  })(data);
  if (!(data as BudgetActionRequest).optionId.trim()) fail();
}

const delta = integer(-Number.MAX_SAFE_INTEGER);

export function decodeRelationshipInteractions(data: unknown, personId: string): RelationshipInteractions {
  object({
    version: integer(1),
    personId: enumeration([personId]),
    available: boolean,
    reason: nullable(text()),
    options: array(object({
      id: text(1, 40),
      label: text(),
      description: text(),
      cost: number(0),
      currency: enumeration(['RUB']),
      deferred: boolean,
      effects: object({
        closeness: delta,
        trust: delta,
        happiness: delta,
        relationships: delta,
        partnerSatisfaction: delta,
        partnerConflict: delta,
      }),
    }), 0, 2),
  })(data);
  return data as RelationshipInteractions;
}

export function validateRelationshipInteraction(data: unknown): asserts data is RelationshipInteractionRequest {
  strictObject({
    expectedVersion: integer(1),
    actionId: text(1, 40),
  })(data);
  if (!(data as RelationshipInteractionRequest).actionId.trim()) fail();
}
