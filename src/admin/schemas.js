// Field definitions that drive every admin form. Adding a column to the
// database and a line here is all it takes to make it editable.

export const profileGroups = [
  {
    title: 'Photo',
    hint: 'Shown beside the headline. Large photos are shrunk automatically before upload.',
    fields: [
      { key: 'photo_path', label: 'Profile photo', type: 'image', prefix: 'profile' },
      { key: 'photo_alt', label: 'Photo description', type: 'text', help: 'Read aloud by screen readers.' },
    ],
  },
  {
    title: 'Top of the page',
    fields: [
      { key: 'full_name', label: 'Full name', type: 'text', required: true },
      { key: 'role_title', label: 'Role', type: 'text', placeholder: 'Software Engineer', help: 'Small line above the headline.' },
      { key: 'hero_headline', label: 'Headline', type: 'textarea', rows: 3, help: 'The big statement. One or two sentences works best.' },
      { key: 'hero_intro', label: 'Intro paragraph', type: 'textarea', rows: 4 },
      { key: 'availability_text', label: 'Availability note', type: 'text', placeholder: 'Open to full-time and remote roles' },
      { key: 'show_availability', label: 'Show the availability note', type: 'bool' },
    ],
  },
  {
    title: 'Highlights',
    hint: 'Short numbers shown in a row under the headline. Two to four reads best.',
    fields: [
      {
        key: 'highlights',
        label: 'Highlights',
        type: 'repeater',
        noun: 'highlight',
        sub: [
          { key: 'value', label: 'Number or result', type: 'text', required: true, placeholder: '40.9 MB → 938 KB' },
          { key: 'label', label: 'What it measures', type: 'text', required: true },
        ],
      },
    ],
  },
  {
    title: 'About',
    fields: [
      { key: 'about_body', label: 'About text', type: 'textarea', rows: 9, help: 'Leave a blank line between paragraphs.' },
      {
        key: 'focus_areas',
        label: 'What I work on',
        type: 'repeater',
        noun: 'focus area',
        sub: [
          { key: 'title', label: 'Title', type: 'text', required: true },
          { key: 'text', label: 'Description', type: 'textarea', rows: 2 },
        ],
      },
    ],
  },
  {
    title: 'Contact',
    fields: [
      { key: 'email', label: 'Email', type: 'email', required: true },
      { key: 'phone', label: 'Phone', type: 'text' },
      { key: 'show_phone', label: 'Show phone number on the site', type: 'bool' },
      { key: 'location', label: 'Location', type: 'text' },
      { key: 'contact_heading', label: 'Contact heading', type: 'text' },
      { key: 'contact_body', label: 'Contact text', type: 'textarea', rows: 2 },
      {
        key: 'links',
        label: 'Profile links',
        type: 'repeater',
        noun: 'link',
        sub: [
          { key: 'label', label: 'Label', type: 'text', required: true, placeholder: 'GitHub' },
          { key: 'url', label: 'URL', type: 'url', required: true, placeholder: 'https://github.com/you' },
        ],
      },
    ],
  },
  {
    title: 'Search and sharing',
    hint: 'Used for the browser tab title and by search engines.',
    fields: [
      { key: 'seo_title', label: 'Page title', type: 'text' },
      { key: 'seo_description', label: 'Page description', type: 'textarea', rows: 2, help: 'Around 150 characters.' },
    ],
  },
]

export const experienceFields = [
  {
    key: 'kind',
    label: 'Type',
    type: 'select',
    options: [
      { value: 'work', label: 'Work experience' },
      { value: 'education', label: 'Education' },
    ],
  },
  { key: 'organization', label: 'Company or school', type: 'text', required: true },
  { key: 'title', label: 'Role or degree', type: 'text', required: true },
  { key: 'location', label: 'Location', type: 'text' },
  { key: 'start_label', label: 'Start', type: 'text', placeholder: 'Jun 2026', half: true },
  { key: 'end_label', label: 'End', type: 'text', placeholder: 'Present', half: true },
  { key: 'summary', label: 'Summary', type: 'textarea', rows: 3 },
  { key: 'bullets', label: 'Key points', type: 'lines', help: 'One per line. The first four show by default; the rest sit behind "Show more".' },
  { key: 'tags', label: 'Technologies', type: 'tags' },
  { key: 'visible', label: 'Show on the site', type: 'bool' },
]
export const experienceBlank = {
  kind: 'work', organization: '', title: '', location: '', start_label: '', end_label: '',
  summary: '', bullets: [], tags: [], visible: true,
}

export const projectFields = [
  { key: 'name', label: 'Project name', type: 'text', required: true },
  { key: 'category', label: 'Category', type: 'text', placeholder: 'Work project', half: true },
  { key: 'status', label: 'Status', type: 'text', placeholder: 'Live demo', half: true },
  { key: 'summary', label: 'Summary', type: 'textarea', rows: 3 },
  { key: 'highlights', label: 'Key points', type: 'lines', help: 'One per line.' },
  { key: 'stack', label: 'Technologies', type: 'tags' },
  { key: 'demo_url', label: 'Live demo URL', type: 'url', placeholder: 'https://…', half: true },
  { key: 'github_url', label: 'Source code URL', type: 'url', placeholder: 'https://github.com/…', half: true },
  { key: 'image_path', label: 'Screenshot (optional)', type: 'image', prefix: 'projects' },
  { key: 'visible', label: 'Show on the site', type: 'bool' },
]
export const projectBlank = {
  name: '', category: '', status: '', summary: '', highlights: [], stack: [],
  demo_url: '', github_url: '', image_path: null, visible: true,
}

export const skillFields = [
  { key: 'title', label: 'Group name', type: 'text', required: true, placeholder: 'Frontend' },
  { key: 'items', label: 'Skills', type: 'tags', help: 'Press Enter or comma after each one.' },
  { key: 'visible', label: 'Show on the site', type: 'bool' },
]
export const skillBlank = { title: '', items: [], visible: true }

export const achievementFields = [
  { key: 'title', label: 'Title', type: 'text', required: true },
  { key: 'issuer', label: 'Issuer', type: 'text', half: true },
  { key: 'date_label', label: 'Date', type: 'text', placeholder: 'Mar 2025', half: true },
  { key: 'description', label: 'Details', type: 'textarea', rows: 2 },
  { key: 'document_id', label: 'Certificate file', type: 'doc', help: 'Pick a public file uploaded under Files.' },
  { key: 'link_url', label: 'Or a link to the credential', type: 'url', placeholder: 'https://…' },
  { key: 'visible', label: 'Show on the site', type: 'bool' },
]
export const achievementBlank = {
  title: '', issuer: '', date_label: '', description: '', document_id: null, link_url: '', visible: true,
}

// ---------- validation and payload helpers ----------

const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function checkValue(field, value) {
  const empty = value === undefined || value === null || (typeof value === 'string' && !value.trim())
  if (field.required && empty) return 'Required'
  if (empty) return null
  if (field.type === 'url' && !URL_RE.test(value.trim())) return 'Enter a full link starting with https://'
  if (field.type === 'email' && !EMAIL_RE.test(value.trim())) return 'Enter a valid email address'
  return null
}

const isBlankRow = (row) => Object.values(row).every((v) => !String(v ?? '').trim())

/** Returns { fieldKey: message }. Empty object means valid. */
export function validate(fields, values) {
  const errors = {}
  for (const f of fields) {
    if (f.type === 'repeater') {
      const rows = (values[f.key] || []).filter((r) => !isBlankRow(r))
      const bad = rows.some((r) => f.sub.some((s) => checkValue(s, r[s.key])))
      if (bad) errors[f.key] = 'Fill in or remove the incomplete rows'
      continue
    }
    const msg = checkValue(f, values[f.key])
    if (msg) errors[f.key] = msg
  }
  return errors
}

/** Picks only the schema's columns and tidies values before saving. */
export function toPayload(fields, values) {
  const out = {}
  for (const f of fields) {
    const v = values[f.key]
    if (f.type === 'repeater') out[f.key] = (v || []).filter((r) => !isBlankRow(r)).map((r) => Object.fromEntries(Object.entries(r).map(([k, x]) => [k, String(x ?? '').trim()])))
    else if (f.type === 'lines' || f.type === 'tags') out[f.key] = (v || []).map((x) => x.trim()).filter(Boolean)
    else if (f.type === 'bool') out[f.key] = Boolean(v)
    else if (f.type === 'image' || f.type === 'doc') out[f.key] = v || null
    else out[f.key] = typeof v === 'string' ? v.trim() : v ?? ''
  }
  return out
}
