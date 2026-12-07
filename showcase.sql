-- Run once in Supabase > SQL Editor (safe to run again). Lets each project belong to the planning and/or fabrication sections, and labels each photo.
alter table projects add column if not exists service text default '';
alter table projects add column if not exists image_labels text[] default '{}';
