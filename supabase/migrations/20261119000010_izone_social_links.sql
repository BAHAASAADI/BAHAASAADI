-- iZone's own TikTok and Instagram accounts, so the website shows their icons
-- (top bar, footer, "Follow iZone") from the start. Only fills empty settings:
-- anything already saved in Dashboard -> Settings is left as it is, and the
-- links can be changed there at any time.
update public.site_settings
set tiktok_url = coalesce(nullif(btrim(tiktok_url), ''), 'https://www.tiktok.com/@izone_store.02'),
    instagram_url = coalesce(nullif(btrim(instagram_url), ''), 'https://www.instagram.com/store_izone');
