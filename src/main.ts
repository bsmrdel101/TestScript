import { basicSetup, EditorView } from "codemirror";
import { keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { javascript } from "@codemirror/lang-javascript";
import { compile } from './scripts/lexer';
import { Interpreter } from './scripts/interpreter';
import './style.css';
import { ctx } from "./scripts/ctx";
import { autocompletion, startCompletion } from "@codemirror/autocomplete";
import { ctxCompletion, functionCompletion, keywordCompletion, operatorCompletion, triggerCompletion } from "./scripts/completion";

interface ScriptTab {
  id: string;
  name: string;
  source: string;
}

interface SavedPrograms {
  programs: ScriptTab[];
  selectedId: string;
}


const STORAGE_KEY = 'mithril-programs';

const interpreter = new Interpreter();

const createProgram = (name: string): ScriptTab => ({
  id: crypto.randomUUID(),
  name,
  source: ''
});

const loadPrograms = (): SavedPrograms => {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (saved) {
    try {
      const data = JSON.parse(saved) as SavedPrograms;

      if (
        Array.isArray(data.programs) &&
        data.programs.length > 0 &&
        data.programs.some((program) => program.id === data.selectedId)
      ) {
        return data;
      }
    } catch (error) {
      console.error('Failed to load saved programs', error);
    }
  }

  const program = {
    ...createProgram('Program 1'),
    source: 'event OnLoad(ctx) {\n\n}'
  };

  return {
    programs: [program],
    selectedId: program.id
  };
};

let savedPrograms = loadPrograms();

const getSelectedProgram = () =>
  savedPrograms.programs.find(program => program.id === savedPrograms.selectedId)!;

const editor = new EditorView({
  doc: getSelectedProgram().source,
  extensions: [
    basicSetup,
    javascript(),
    keymap.of([indentWithTab]),
    autocompletion({
      override: [
        ctxCompletion,
        triggerCompletion,
        keywordCompletion,
        operatorCompletion,
        functionCompletion
      ],
      activateOnTyping: true
    }),
    EditorView.updateListener.of(update => {
      if (!update.docChanged) return;

      const transaction = update.transactions.find(transaction =>
        transaction.newDoc.sliceString(
          update.state.selection.main.head - 1,
          update.state.selection.main.head
        ) === '.'
      );

      if (transaction) {
        startCompletion(update.view);
      }
    })
  ],
  parent: document.createElement('div')
});

const app = document.getElementById('app')!;

const tabsContainer = document.createElement('div');
tabsContainer.className = 'tabs-container';

const editorContainer = document.createElement('div');
editorContainer.className = 'editor-container';

editorContainer.appendChild(editor.dom);

const controlsContainer = document.createElement('div');
controlsContainer.className = 'controls-container';

app.appendChild(tabsContainer);
app.appendChild(editorContainer);
app.appendChild(controlsContainer);

const save = () => {
  getSelectedProgram().source = editor.state.doc.toString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(savedPrograms));
};

const renderTabs = () => {
  tabsContainer.innerHTML = '';

  savedPrograms.programs.forEach(program => {
    const tabContainer = document.createElement('div');
    tabContainer.className = 'program-tab-container';

    const tab = document.createElement('button');
    tab.className = `program-tab ${program.id === savedPrograms.selectedId ? 'active' : ''}`;
    tab.textContent = program.name;

    tab.addEventListener('click', () => {
      if (program.id === savedPrograms.selectedId) return;

      getSelectedProgram().source = editor.state.doc.toString();
      savedPrograms.selectedId = program.id;

      editor.dispatch({
        changes: {
          from: 0,
          to: editor.state.doc.length,
          insert: program.source
        }
      });

      renderTabs();
    });

    const menuButton = document.createElement('button');
    menuButton.className = 'program-tab-menu-btn';
    menuButton.textContent = '⋮';

    const menu = document.createElement('div');
    menu.className = 'program-tab-menu';

    const renameButton = document.createElement('button');
    renameButton.textContent = 'Rename';

    renameButton.addEventListener('click', () => {
      const name = prompt('Enter a new program name:', program.name);

      if (!name?.trim()) return;

      program.name = name.trim();
      save();
      renderTabs();
    });

    const deleteButton = document.createElement('button');
    deleteButton.textContent = 'Delete';

    deleteButton.addEventListener('click', () => {
      if (savedPrograms.programs.length === 1) {
        alert('You must have at least one program.');
        return;
      }

      if (!confirm(`Delete "${program.name}"?`)) return;

      const index = savedPrograms.programs.findIndex(
        item => item.id === program.id
      );

      savedPrograms.programs.splice(index, 1);

      if (savedPrograms.selectedId === program.id) {
        const nextProgram = savedPrograms.programs[
          Math.max(0, index - 1)
        ];

        savedPrograms.selectedId = nextProgram.id;

        editor.dispatch({
          changes: {
            from: 0,
            to: editor.state.doc.length,
            insert: nextProgram.source
          }
        });
      }

      save();
      renderTabs();
    });

    menu.appendChild(renameButton);
    menu.appendChild(deleteButton);

    menuButton.addEventListener('click', event => {
      event.stopPropagation();

      const isOpen = menu.classList.contains('visible');

      document.querySelectorAll('.program-tab-menu.visible').forEach(
        element => element.classList.remove('visible')
      );

      if (!isOpen) {
        menu.classList.add('visible');
      }
    });

    tabContainer.appendChild(tab);
    tabContainer.appendChild(menuButton);
    tabContainer.appendChild(menu);

    tabsContainer.appendChild(tabContainer);
  });

  const newTab = document.createElement('button');
  newTab.className = 'new-tab-btn';
  newTab.textContent = '+';

  newTab.addEventListener('click', () => {
    getSelectedProgram().source = editor.state.doc.toString();

    const program = createProgram(
      `Program ${savedPrograms.programs.length + 1}`
    );

    savedPrograms.programs.push(program);
    savedPrograms.selectedId = program.id;

    editor.dispatch({
      changes: {
        from: 0,
        to: editor.state.doc.length,
        insert: program.source
      }
    });

    renderTabs();
  });

  tabsContainer.appendChild(newTab);
};

const trigger = (event: Trigger) => {
  const result = compile(editor.state.doc.toString());
  const eventCtx = ctx[event];

  if (!eventCtx) return;
  if (result.error || !result.program) {
    console.error(result.error);
    return;
  }

  interpreter.trigger(result.program, event, eventCtx);
};

controlsContainer.insertAdjacentHTML('beforeend', `
  <button id="save-btn" class="run-btn">Save</button>
  |
  <button class="run-btn event-btn">OnLoad</button>
  <button class="run-btn event-btn">BeforeRoll</button>
  <button class="run-btn event-btn">AfterRoll</button>
`);

document.getElementById('save-btn')!.addEventListener('click', save);

document.querySelectorAll('.event-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    trigger(btn.textContent as Trigger);
  });
});

renderTabs();
