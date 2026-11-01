import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sectionLayoutRoot = fileURLToPath(new URL('../', import.meta.url));
export const sectionLayoutFiles = [
  'base', 'sections', 'phone', 'themes', 'player-preview', 'app-preview',
  'app-settings', 'app-song-edit', 'app-library', 'app-home', 'app-motion',
  'app-header', 'app-theme-transition', 'dsp', 'app-glass', 'desktop', 'motion',
  'content-fonts', 'desktop-fonts', 'phone-fonts',
].map(name => 'assets/css/' + name + '.css');
const digest = value => createHash('sha256').update(value).digest('hex');
const attribute = (tag, name) => new RegExp('\\s' + name + '=("[^"]*"|\'[^\']*\')', 'i').exec(tag)?.[1].slice(1, -1);
const removeAttribute = (tag, name) => tag.replace(new RegExp('\\s' + name + '=(?:"[^"]*"|\'[^\']*\')', 'gi'), '');
function updateAttribute(tag, name, value) {
  const pattern = new RegExp('(\\s' + name + '=)("[^"]*"|\'[^\']*\')', 'i');
  return pattern.test(tag)
    ? tag.replace(pattern, (_match, prefix, current) => prefix + current[0] + value + current[0])
    : tag.replace(/>$/, ' ' + name + '="' + value + '">');
}
const sectionTags = /<section\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
const isStation = tag => (attribute(tag, 'class') || '').split(/\s+/).includes('station');

function cleanStyle(value) {
  return value.split(';').filter(declaration => !/^\s*--sh(?:\d+)?\s*:/.test(declaration)).join(';').trim().replace(/;+$/, '');
}

export function normalizeSectionBody(html) {
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1];
  if (body === undefined) throw new Error('Section layout input has no body');
  return body.replace(sectionTags, tag => {
    if (!isStation(tag)) return tag;
    const original = attribute(tag, 'style');
    let output = removeAttribute(tag, 'data-render-size');
    if (original !== undefined) {
      output = removeAttribute(output, 'style');
      const style = cleanStyle(original);
      if (style) output = output.replace(/>$/, ' style="' + style + '">');
    }
    return output;
  }).replace(/\?v=[a-f0-9]+/g, '').replace(/\s+/g, ' ').trim();
}

export function sectionGeometrySource(directory = sectionLayoutRoot) {
  const files = sectionLayoutFiles.map(path => ({ path, sha256: digest(readFileSync(join(directory, path))) }));
  const html = Object.fromEntries([['zh', 'index.html'], ['en', 'en/index.html']].map(([language, path]) => [language, digest(normalizeSectionBody(readFileSync(join(directory, path), 'utf8')))]));
  return { files, html, signature: digest(JSON.stringify({ files, html })) };
}

export function sectionModelVersion(model) {
  const content = { ...model };
  delete content.version;
  return 'sl-' + digest(JSON.stringify(content)).slice(0, 12);
}

export function validateSectionLayout(model) {
  if (!model || model.schema !== 1 || model.viewportHeight !== 844 || !Array.isArray(model.widths) || model.widths.length < 2) throw new Error('Invalid section layout model');
  if (!model.widths.every((width, index) => Number.isInteger(width) && width >= 320 && (!index || width > model.widths[index - 1]))) throw new Error('Section widths must be ascending unique integers');
  if (!Array.isArray(model.sections) || !model.sections.length || new Set(model.sections).size !== model.sections.length || model.sections.some(id => !/^[a-z][a-z0-9-]*$/.test(id) || ['download', 'play'].includes(id))) throw new Error('Invalid section ids');
  for (const language of ['zh', 'en']) for (const width of model.widths) {
    const sample = model.languages?.[language]?.samples?.[width];
    if (!sample || !Number.isFinite(sample.documentHeight) || sample.documentHeight <= 0) throw new Error('Missing section measurement: ' + language + '/' + width);
    if (Object.keys(sample.heights).join(',') !== model.sections.join(',')) throw new Error('Mismatched section measurements: ' + language + '/' + width);
    if (Object.values(sample.heights).some(height => !Number.isFinite(height) || height <= 0)) throw new Error('Invalid measured height: ' + language + '/' + width);
  }
  if (!model.source || !/^[a-f0-9]{64}$/.test(model.source.signature) || !/^[a-f0-9]{40}$/.test(model.source.revision)) throw new Error('Missing section geometry source signature');
  if (!Array.isArray(model.source.files) || model.source.files.map(file => file.path).join(',') !== sectionLayoutFiles.join(',') || model.source.files.some(file => !/^[a-f0-9]{64}$/.test(file.sha256))) throw new Error('Invalid section geometry file signatures');
  if (!model.source.html || !['zh', 'en'].every(language => /^[a-f0-9]{64}$/.test(model.source.html[language])) || digest(JSON.stringify({ files: model.source.files, html: model.source.html })) !== model.source.signature) throw new Error('Invalid section geometry source signature');
  if (model.version !== sectionModelVersion(model)) throw new Error('Section layout model version does not match its contents');
  return model;
}

export function readSectionLayout(directory = sectionLayoutRoot) {
  return validateSectionLayout(JSON.parse(readFileSync(join(directory, 'tools/data/section-layout.json'), 'utf8')));
}

export function estimateSectionHeight(model, language, id, width) {
  if (!model.languages[language] || !model.sections.includes(id)) throw new Error('Unknown section language or id');
  if (!Number.isFinite(width)) throw new Error('Section width must be finite');
  const widths = model.widths;
  const index = Math.max(0, Math.min(widths.length - 2, widths.findIndex((value, position) => position < widths.length - 1 && width < widths[position + 1])));
  const segment = width >= widths.at(-1) ? widths.length - 2 : index;
  const x0 = widths[segment], x1 = widths[segment + 1];
  const y0 = model.languages[language].samples[x0].heights[id], y1 = model.languages[language].samples[x1].heights[id];
  const fraction = Math.max(0, Math.min(1, (width - x0) / (x1 - x0)));
  return y0 + (y1 - y0) * fraction;
}

const number = value => String(Number(value.toFixed(6)));
function segmentValue(model, language, id, index) {
  const widths = model.widths, x0 = widths[index], x1 = widths[index + 1];
  const y0 = model.languages[language].samples[x0].heights[id], y1 = model.languages[language].samples[x1].heights[id];
  if (y0 === y1) return number(y0) + 'px';
  const slope = (y1 - y0) / (x1 - x0), intercept = y0 - slope * x0;
  const linear = 'calc(' + number(intercept) + 'px ' + (slope < 0 ? '- ' : '+ ') + number(Math.abs(slope) * 100) + 'vw)';
  const value = 'clamp(' + number(Math.min(y0, y1)) + 'px,' + linear + ',' + number(Math.max(y0, y1)) + 'px)';
  return value;
}

// 同步返回内联占位，页面加载不需要再请求测量模型
export function applySectionLayout(html, language, model = readSectionLayout()) {
  validateSectionLayout(model);
  if (!['zh', 'en'].includes(language)) throw new Error('Unknown section layout language: ' + language);
  const found = [];
  const output = html.replace(/<html\b[^>]*>/i, tag => updateAttribute(updateAttribute(tag, 'data-section-rendering', model.version), 'data-section-widths', model.widths.join(','))).replace(sectionTags, tag => {
    if (!isStation(tag)) return tag;
    const id = attribute(tag, 'id');
    if (['download', 'play'].includes(id)) return tag;
    if (!model.sections.includes(id) || found.includes(id)) throw new Error('Unexpected section layout target: ' + id);
    found.push(id);
    const style = cleanStyle(attribute(tag, 'style') || '');
    const variables = model.widths.slice(0, -1).map((_width, index) => '--sh' + index + ':' + segmentValue(model, language, id, index)).join(';');
    return removeAttribute(removeAttribute(tag, 'data-render-size'), 'style').replace(/>$/, ' data-render-size="' + id + '" style="' + (style ? style + ';' : '') + variables + '">');
  });
  if (found.join(',') !== model.sections.join(',')) throw new Error('Section layout targets do not match the model');
  return output;
}

export function buildSectionLayoutCss(model = readSectionLayout()) {
  validateSectionLayout(model);
  const selector = 'html[data-section-rendering="' + model.version + '"] .station[data-render-size]';
  return '/* Generated by tools/build-section-layout.mjs; edit the measured model */\n' + selector + '{--sh:var(--sh0);--section-visibility:auto}\n' + model.widths.slice(1, -1).map((width, index) => '@media(min-width:' + width + 'px){' + selector + '{--sh:var(--sh' + (index + 1) + ')}}').join('\n') + '\n';
}
