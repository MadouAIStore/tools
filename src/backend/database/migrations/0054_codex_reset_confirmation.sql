-- 公开索引已核验过的帖子可能存为 []，授权时间线也可能已越过确认帖。补回这条已经核对的原文，保留同步游标。
INSERT INTO ai_reset_posts (tool, post_id, announced_at, events)
VALUES ('codex', '2128395632465576043', '2026-12-03T07:47:17.115Z', '[
  {
    "id": "codex-2128395632465576043-reset-completed",
    "tool": "codex",
    "announcedAt": "2026-12-03T07:47:17.115Z",
    "kind": "reset",
    "stage": "completed",
    "details": {
      "zh-CN": "团队确认本轮使用额度重置已完成。",
      "en": "The team confirmed that the quota reset was complete."
    },
    "audience": {
      "zh-CN": "具体适用范围见原公告",
      "en": "See the announcement for eligibility."
    },
    "sourceUrl": "https://x.com/thsottiaux/status/2128395632465576043",
    "sourceName": "Tibo",
    "excerpt": "My dot just confirmed that the reset is done"
  }
]'::jsonb)
ON CONFLICT (tool, post_id) DO UPDATE SET events = EXCLUDED.events, announced_at = EXCLUDED.announced_at
WHERE ai_reset_posts.events = '[]'::jsonb;
