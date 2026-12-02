import { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { ctx } from "./ctx";


const keywords: Completion[] = [
  { label: 'var', type: 'keyword', detail: 'Variable declaration', apply: 'var ' },
  { label: 'if', type: 'keyword', detail: 'Conditional statement', apply: 'if () {\n\t\n}' },
  { label: 'else', type: 'keyword', detail: 'Alternative branch', apply: 'else {\n\t\n}' },
  { label: 'while', type: 'keyword', detail: 'While loop', apply: 'while () {\n\t\n}' },
  { label: 'for', type: 'keyword', detail: 'For loop', apply: 'for (var i = 0; i < 10; i++) {\n\t\n}' },
  { label: 'event', type: 'keyword', detail: 'Event handler', apply: 'event () {\n\t\n}' },
  { label: 'fn', type: 'keyword', detail: 'Function declaration', apply: 'fn () {\n\t\n}' },
  { label: 'return', type: 'keyword', detail: 'Return a value', apply: 'return ' },
  { label: 'exit', type: 'keyword', detail: 'Exit script execution', apply: 'exit;' },
  { label: 'print', type: 'function', detail: 'Print a value', apply: 'print();' },
  { label: 'true', type: 'constant' },
  { label: 'false', type: 'constant' }
];

const triggers: Completion[] = [
  'OnLoad',
  'OnPlayerJoin',
  'OnPlayerLeave',
  'OnDeath',
  'OnPlayerDeath',
  'OnRoundStart',
  'OnTurnStart',
  'OnTokenMove',
  'BeforeRoll',
  'AfterRoll',
  'BeforeAtk',
  'AfterAtk',
  'BeforeDmg',
  'AfterDmg'
].map(label => ({
  label,
  type: 'enum'
}));

const operators: Completion[] = [
  { label: '+', type: 'operator' },
  { label: '-', type: 'operator' },
  { label: '*', type: 'operator' },
  { label: '/', type: 'operator' },
  { label: '%', type: 'operator' },
  { label: '==', type: 'operator' },
  { label: '!=', type: 'operator' },
  { label: '<', type: 'operator' },
  { label: '>', type: 'operator' },
  { label: '<=', type: 'operator' },
  { label: '>=', type: 'operator' },
  { label: '&&', type: 'operator' },
  { label: '||', type: 'operator' },
  { label: '=', type: 'operator' },
  { label: '+=', type: 'operator' },
  { label: '-=', type: 'operator' },
  { label: '*=', type: 'operator' },
  { label: '/=', type: 'operator' },
  { label: '++', type: 'operator' },
  { label: '--', type: 'operator' }
];

const getActiveEvent = (context: CompletionContext) => {
  const source = context.state.doc.sliceString(0, context.pos);
  const regex = /\bevent\s+(\w+)\s*\(\s*(\w+)\s*\)\s*\{/g;

  let match: RegExpExecArray | null;
  let activeEvent: { trigger: string; parameter: string } | undefined;

  while ((match = regex.exec(source)) !== null) {
    activeEvent = {
      trigger: match[1],
      parameter: match[2]
    };
  }

  return activeEvent;
};

const getValueAtPath = (value: unknown, path: string[]): unknown => {
  let current = value;

  for (const part of path) {
    if (Array.isArray(current)) {
      const index = Number(part);

      if (!Number.isInteger(index) || index < 0) return undefined;

      current = current[index];
      continue;
    }

    if (current === null || typeof current !== 'object') return undefined;

    current = (current as Record<string, unknown>)[part];
  }

  return current;
};

const getProperties = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    value = value[0];
  }

  if (value === null || typeof value !== 'object') return [];

  return Object.keys(value);
};

export const ctxCompletion = (context: CompletionContext): CompletionResult | null => {
  const word = context.matchBefore(/[A-Za-z_$]\w*$/);

  if (!word && !context.explicit) return null;

  const activeEvent = getActiveEvent(context);

  if (!activeEvent) return null;

  const eventCtx = ctx[activeEvent.trigger as Trigger];

  if (!eventCtx) return null;

  const beforeWord = context.state.doc.sliceString(0, word?.from ?? context.pos);

  const pathMatch = beforeWord.match(
    new RegExp(`(${activeEvent.parameter}(?:\\.[A-Za-z_$][\\w$]*|\\[\\d+\\])*)\\.$`)
  );

  if (!pathMatch) return null;

  const path = pathMatch[1].match(/[A-Za-z_$][\w$]*|\d+/g);

  if (!path) return null;

  const value = getValueAtPath(eventCtx, path.slice(1));
  const properties = getProperties(value);

  return {
    from: word?.from ?? context.pos,
    options: properties.map(property => ({
      label: property,
      type: 'property'
    })),
    validFor: /^[A-Za-z_$]\w*$/
  };
};

export const keywordCompletion = (context: CompletionContext): CompletionResult | null => {
  const word = context.matchBefore(/[A-Za-z_$]\w*$/);

  if (!word) return null;

  return {
    from: word.from,
    options: keywords,
    validFor: /^[A-Za-z_$]\w*$/
  };
};

export const triggerCompletion = (context: CompletionContext): CompletionResult | null => {
  const word = context.matchBefore(/[A-Za-z_$]\w*$/);

  if (!word) return null;

  const beforeWord = context.state.doc.sliceString(0, word.from);

  if (!/\bevent\s+$/.test(beforeWord)) return null;

  return {
    from: word.from,
    options: triggers,
    validFor: /^[A-Za-z_$]\w*$/
  };
};

export const operatorCompletion = (context: CompletionContext): CompletionResult | null => {
  if (!context.explicit) return null;

  return {
    from: context.pos,
    options: operators
  };
};

export const functionCompletion = (context: CompletionContext): CompletionResult | null => {
  const word = context.matchBefore(/[A-Za-z_$]\w*$/);
  if (!word) return null;

  const source = context.state.doc.toString();
  const regex = /\bfn\s+([A-Za-z_$]\w*)\s*\(([^)]*)\)/g;

  const options: Completion[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(source)) !== null) {
    const parameters = match[2]
      .split(',')
      .map(parameter => parameter.trim())
      .filter(Boolean);

    options.push({
      label: match[1],
      type: "function",
      detail: `(${parameters.join(", ")})`,
      apply: `${match[1]}(${parameters.join(", ")})`
    });
  }

  return {
    from: word.from,
    options,
    validFor: /^[A-Za-z_$]\w*$/
  };
};
