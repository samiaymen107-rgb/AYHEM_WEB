# AYHEM Studio — Social Network Product Blueprint

## Purpose
Build a first-party social-network product as a demonstration project generated and maintained by AYHEM Studio. This is a new, isolated product module; it must not replace the existing AYHEM assistant, cloud-memory, authentication, or AI Gateway flows.

## Current milestone: UI prototype
Path: `prototypes/ayhem-social-network/index.html`

The prototype is a responsive Arabic RTL front end with local-only demo data. It demonstrates feed rendering, post creation, likes, comments, saved posts, basic filtering, search, and sorting. It is not a production social network and must never be described as one.

## Target architecture
- Web client: responsive React/Vite or existing supported app shell after a repository-wide build review.
- Auth: existing Supabase Auth, preserving current sign-in/session behavior.
- Database: isolated social tables with explicit owner and visibility model.
- Media: Supabase Storage with private-by-default policies and signed access where appropriate.
- Realtime: only for approved feed/comment/notification use cases.
- Server functions: validate inputs, enforce rate limits, and keep secrets server-side.
- Observability: append-only activity/audit events for sensitive moderation and administrative actions.

## Proposed data model (not yet applied)
- `social_profiles`: user_id PK/FK to auth.users, handle, display_name, avatar_path, bio, created_at, updated_at.
- `social_posts`: id, author_id, body, media_path nullable, visibility, created_at, updated_at.
- `social_comments`: id, post_id, author_id, body, created_at.
- `social_reactions`: post_id, user_id, reaction, created_at; unique(post_id,user_id).
- `social_follows`: follower_id, followed_id, created_at; unique(follower_id,followed_id), no self-follow.
- `social_groups`: id, owner_id, name, description, visibility, created_at.
- `social_group_members`: group_id, user_id, role, joined_at.
- `social_saved_posts`: user_id, post_id, created_at; unique(user_id,post_id).
- `social_notifications`: id, recipient_id, actor_id, event_type, object_id, read_at, created_at.

## Security requirements
- Enable RLS on every exposed table.
- Use `TO authenticated` with ownership/visibility predicates; authenticated-only is not sufficient.
- UPDATE policies must include both USING and WITH CHECK.
- Never authorize from user-editable user_metadata.
- Do not expose service-role keys to the browser.
- Validate post/comment length, media MIME/size, and rate limits server-side.
- Add moderation/report/block workflows before public launch.
- Add integration tests proving one user cannot read or mutate another user's private records.
- Avoid SECURITY DEFINER unless specifically justified and reviewed.

## Acceptance criteria for production readiness
1. Authenticated users can create and edit their own profile.
2. Public/follower/group visibility is enforced server-side by RLS.
3. Users can create, edit, delete their own posts and comments only.
4. Reactions, follows, saved posts, and group membership enforce uniqueness and ownership.
5. Media access follows post visibility.
6. Abuse controls, reporting, blocking, pagination, and rate limiting exist.
7. Automated tests cover cross-user isolation and unauthorized mutations.
8. Existing AYHEM memory and login regression tests pass.
9. A staging deployment is reviewed before production release.

## Governance
Work on a dedicated branch. Do not delete or overwrite stable files. No production schema changes or deployment are included in the UI-prototype milestone.
