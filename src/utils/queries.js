import { supabase } from '../supabaseClient';

// All Supabase reads used by the pages, in one place.
// Each returns plain data or throws.

// One project with all its artworks, in ONE request (used to be two).
// The thumbnail page and the detail page share this, so opening a detail
// page from the thumbnails needs no new request at all.
export async function fetchProjectWithArtworks(slug) {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, path, artworks (*)')
    .eq('path', slug)
    .order('display_order', { referencedTable: 'artworks', ascending: true })
    .maybeSingle();
  if (error) throw error;
  return data; // null when the project does not exist
}

// Archive grid: every inactive project with its first artwork.
export async function fetchArchiveProjects() {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, path, artworks (image_url, display_order)')
    .eq('is_active', false)
    .order('display_order', { ascending: true });
  if (error) throw error;
  return data;
}

// Projects shown in the menu.
export async function fetchMenuProjects() {
  const { data, error } = await supabase
    .from('projects')
    .select('id, name, path')
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  if (error) throw error;
  return data;
}

// Contact page text (table site_contact, one row). Returns null if the table
// does not exist yet, so the page can use its built-in text.
export async function fetchContact() {
  const { data, error } = await supabase
    .from('site_contact')
    .select('intro, email, instagram')
    .eq('id', 1)
    .maybeSingle();
  if (error) return null;
  return data;
}
