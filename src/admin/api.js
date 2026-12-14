// Everything the admin dashboard reads and writes in Supabase.
// Writes only work for a logged-in admin (see supabase/admin-setup.sql).

import { supabase } from '../supabaseClient';

function check({ data, error }) {
  if (error) throw error;
  return data;
}

// ---------- projects & artworks ----------

export async function listProjects() {
  return check(
    await supabase
      .from('projects')
      .select('*, artworks (id)')
      .order('display_order', { ascending: true })
  );
}

export async function createProject(fields) {
  return check(await supabase.from('projects').insert(fields).select().single());
}

export async function updateRow(table, id, fields) {
  return check(await supabase.from(table).update(fields).eq('id', id).select().single());
}

export async function deleteRow(table, id) {
  return check(await supabase.from(table).delete().eq('id', id));
}

export async function listArtworks(projectId) {
  return check(
    await supabase
      .from('artworks')
      .select('*')
      .eq('project_id', projectId)
      .order('display_order', { ascending: true })
  );
}

export async function createArtwork(fields) {
  return check(await supabase.from('artworks').insert(fields).select().single());
}

// Give rows display_order 1, 2, 3… in the order of the array.
// Done in two passes so a "unique order" rule in the database never trips.
export async function saveOrder(table, rows) {
  const changed = rows.filter((r, i) => r.display_order !== i + 1);
  if (!changed.length) return;
  const temp = 100000 + Math.floor(Math.random() * 100000);
  for (const [i, r] of changed.entries()) {
    check(await supabase.from(table).update({ display_order: temp + i }).eq('id', r.id));
  }
  for (const r of changed) {
    check(await supabase.from(table).update({ display_order: rows.indexOf(r) + 1 }).eq('id', r.id));
  }
}

// ---------- statement ----------

export async function getStatement() {
  return check(
    await supabase
      .from('artist_statement')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
  );
}

export async function saveStatement(row, content) {
  if (row?.id != null) return updateRow('artist_statement', row.id, { content });
  return check(await supabase.from('artist_statement').insert({ content }).select().single());
}

// ---------- contact ----------

export async function getContact() {
  return check(await supabase.from('site_contact').select('*').eq('id', 1).maybeSingle());
}

export async function saveContact(fields) {
  return check(
    await supabase
      .from('site_contact')
      .upsert({ id: 1, ...fields, updated_at: new Date().toISOString() })
      .select()
      .single()
  );
}

// ---------- CV ----------

export async function listCv() {
  const cats = check(
    await supabase
      .from('cv_categories')
      .select('*, cv_items (*)')
      .order('display_order', { ascending: true })
  );
  for (const c of cats) c.cv_items.sort((a, b) => a.display_order - b.display_order);
  return cats;
}

// The column in cv_items that points at its category (usually "category_id").
// Worked out from existing rows so we never guess wrong.
export function cvLinkColumn(cats) {
  for (const c of cats) {
    for (const item of c.cv_items) {
      const key = Object.keys(item).find((k) => k !== 'id' && k.endsWith('_id') && item[k] === c.id);
      if (key) return key;
    }
  }
  return 'category_id';
}

export async function createRow(table, fields) {
  return check(await supabase.from(table).insert(fields).select().single());
}

export async function uploadResume(file) {
  const { error } = await supabase.storage
    .from('documents')
    .upload('Xilei Ceci Chen Resume.pdf', file, {
      contentType: 'application/pdf',
      upsert: true,
      cacheControl: '60',
    });
  if (error) throw error;
}
