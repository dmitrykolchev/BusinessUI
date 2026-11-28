import { html } from 'lit';
import { initialDocuments } from '../../../state/mock-data';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-document-previewer';

const mdDoc = initialDocuments.find((d) => d.id === 'doc-1') || initialDocuments[0];
const svgDoc = initialDocuments.find((d) => d.id === 'doc-2') || initialDocuments[1];
const pdfDoc = initialDocuments.find((d) => d.id === 'doc-3') || initialDocuments[2];
const csvDoc = initialDocuments.find((d) => d.id === 'doc-11') || initialDocuments[0];
const jsonDoc = initialDocuments.find((d) => d.id === 'doc-4') || initialDocuments[0];
const sqlDoc = initialDocuments.find((d) => d.id === 'doc-7') || initialDocuments[0];
const binaryDoc = initialDocuments.find((d) => d.id === 'doc-19') || initialDocuments[0];

export const meta: ComponentStoryMeta = {
  title: 'Common/Document Previewer',
  component: 'app-document-previewer',
  category: 'Common',
  description:
    'Встроенный просмотрщик документов без скачивания. PDF — Blob Object URL в iframe со своим просмотрщиком; изображения/SVG — zoom-бар по канону читалки Блога (icon-кнопки шага 5% + dropdown пресетов 50–200%, appearance="bare"); Markdown — app-markdown в форматированном виде и app-code-editor (Monaco) в исходнике; JSON/SQL/YAML/TS и другие текстовые файлы — тот же Monaco с подсветкой синтаксиса по языку расширения; CSV — таблица с переключением в сырой текст; fallback для бинарных форматов. Панели скроллят сами (рендер-панель, Monaco, PDF-viewer), внешняя полоса и резерв под скроллбар отсутствуют.',
  propsDoc: {
    document: 'Single document to preview (id + metadata)',
    documents: 'Document list with a selector when more than one is provided',
    compact: 'Reduced chrome for embedding inside cards',
    showHeader: 'Shows the document header bar',
    showExpand: 'Shows the expand-to-fullscreen control',
    height: 'Preview viewport height (CSS length); "auto" — fill mode: shell and viewport stretch to the full height of the consumer container (the document preview card)',
  },
  eventsDoc: {
    'select-document': {
      detail: '{ document: DocumentItem }',
      description: 'Fires when a document row is selected',
    },
    expand: {
      detail: '{ document: DocumentItem }',
      description: 'Fires when a folder is expanded',
    },
    download: {
      detail: '{ document: DocumentItem }',
      description: 'Fires when a document download is requested',
    },
  },
  stories: [
    {
      name: 'PDF Document Preview',
      description: 'Встроенный просмотр PDF-файла (договор ДГ-2026/001) без скачивания.',
      render: () => html`
        <app-document-previewer
          .document="${pdfDoc}"
          .documents="${[pdfDoc, mdDoc, svgDoc]}"
          height="460px"
        ></app-document-previewer>
      `,
    },
    {
      name: 'Image & Diagram Zoom Preview',
      description:
        'Просмотр векторной SVG-схемы: zoom-бар канона читалки Блога — ZoomOut/ZoomIn с шагом 5% и dropdown пресетов 50–200% (appearance="bare"), фон-сетка для прозрачности.',
      render: () => html`
        <app-document-previewer
          .document="${svgDoc}"
          height="420px"
        ></app-document-previewer>
      `,
    },
    {
      name: 'Markdown Rendered / Source',
      description:
        'Переключатель «Форматированный / Исходник»: app-markdown и app-code-editor (Monaco, language markdown) с номерами строк и переносом из тулбара.',
      render: () => html`
        <app-document-previewer
          .document="${mdDoc}"
          height="360px"
        ></app-document-previewer>
      `,
    },
    {
      name: 'CSV Table Preview',
      description: 'Табличный просмотр CSV-регламента с переключением в сырой текст.',
      render: () => html`
        <app-document-previewer
          .document="${csvDoc}"
          height="320px"
        ></app-document-previewer>
      `,
    },
    {
      name: 'Text Source with Monaco Highlighting',
      description:
        'JSON и SQL-исходники рендерятся app-code-editor (Monaco) с подсветкой синтаксиса по языку расширения (json → json, sql → sql), номерами строк и переносом из тулбара.',
      render: () => html`
        <div style="display: flex; flex-direction: column; gap: 1rem;">
          <app-document-previewer
            .document="${jsonDoc}"
            height="320px"
          ></app-document-previewer>
          <app-document-previewer
            .document="${sqlDoc}"
            height="320px"
          ></app-document-previewer>
        </div>
      `,
    },
    {
      name: 'Fill Mode (height="auto")',
      description:
        'Режим заполнения для карточки просмотра: shell и viewport растягиваются flex на всю высоту контейнера потребителя, панель скроллит внутри.',
      render: () => html`
        <div style="display: flex; height: 420px;">
          <app-document-previewer
            .document="${mdDoc}"
            height="auto"
          ></app-document-previewer>
        </div>
      `,
    },
    {
      name: 'Binary Format Fallback',
      description: 'Информативная карточка метаданных с кнопкой скачивания для .xlsx/.docx.',
      render: () => html`
        <app-document-previewer
          .document="${binaryDoc}"
          height="280px"
        ></app-document-previewer>
      `,
    },
  ],
};

export default meta;
