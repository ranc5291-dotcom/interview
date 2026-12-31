// System-design knowledge bank: realistic design prompts with private reference blueprints.

import type { KnowledgeSystemDesignQuestion } from './knowledge-types';

export const SYSTEM_DESIGN_BANK: KnowledgeSystemDesignQuestion[] = [
  {
    id: 'sd-url-shortener',
    title: 'Design a Distributed URL Shortener (Bitly)',
    prompt: 'Design a scalable URL shortener like bit.ly. Start with requirements and API design, then cover ID generation, storage, caching, and collision handling.',
    displayText: `Design a global URL shortener service (like bit.ly / TinyURL).

Functional Requirements:
• Given a long URL, generate a unique short alias (e.g., 7 characters, Base62).
• Redirect users visiting the short URL to the original URL (301 or 302).
• Optional: custom aliases, expiration, click analytics.

Non-Functional Requirements:
• 100M new URLs per month, 10:1 read-to-write ratio (about 40 writes/s, 400 reads/s average, 2,000 reads/s peak).
• Redirect latency under 25ms globally; 99.99% availability.

Discuss: API design, ID generation and collisions, database choice and schema, caching, analytics, and failure modes.`,
    difficulty: 'medium',
    tags: ['system_design', 'nodejs', 'python', 'sql', 'cloud', 'networks'],
    hints: [
      'With Base62 ([a-zA-Z0-9]), 62^7 is about 3.5 trillion unique keys — enough for ~3,000 years at 100M/month.',
      'HTTP 301 is cached by browsers (fewer hits, lost analytics); HTTP 302 always hits your server (analytics-friendly).',
      'A key-value store with shortCode as key is the natural fit; cache hot keys in Redis.',
    ],
    constraints: [
      'About 40 writes/s average, 2,000 reads/s peak',
      'Redirect p99 < 25ms globally',
      '99.99% availability, links should not break',
    ],
    followUps: [
      'How do you generate short codes without a central bottleneck or collisions?',
      'What would you cache and for how long? How do you handle hot URLs?',
      'How would you serve redirects closer to users globally?',
      'How do you prevent abuse (malware/phishing links) and handle expired links?',
    ],
    blueprint: [
      'Requirements: clarify read/write ratio, latency, retention/expiry, custom aliases, analytics, and consistency needs.',
      'API: POST /urls {longUrl, expiresAt, customAlias?} -> {shortUrl}; GET /{code} -> 301/302 Location header; optional GET /urls/{code}/stats.',
      'ID generation options: (a) DB auto-increment + Base62 encoding — simple, unique, but exposes volume and can bottleneck; (b) pre-generated key pool (Key Generation Service) — no collision check on hot path; (c) hash(longUrl) + Base62, handle collisions by appending a counter/salt or rehashing; (d) distributed ID generator (Snowflake) then Base62. 62^7 = ~3.5T keys.',
      'Storage: short_code (PK) -> long_url, created_at, expires_at, owner. A key-value store (DynamoDB/Cassandra) or sharded relational DB both work; partition by hash(short_code) to spread load.',
      'Caching: Redis cache-aside for code -> long_url; hot URLs benefit hugely from cache; TTL bounded by link expiry. CDN/edge cache for redirects where analytics allow 301/edge logs.',
      'Read/write path: write validates URL, generates unique code (retry on collision), persists, writes through/evicts cache; read checks cache first, then DB, then returns redirect.',
      'Reliability: multi-region read replicas or replicated KV; no single point of failure; idempotency for retries; rate limiting and abuse scanning (blocklist, malware API); async click analytics via queue to keep redirect path fast.',
      'Trade-offs: 301 vs 302; SQL vs KV; custom alias uniqueness requires a secondary index/claim; deletion/expiry via TTL or background job.',
    ],
  },
  {
    id: 'sd-rate-limiter',
    title: 'Design a Distributed API Rate Limiter',
    prompt: 'Design a distributed rate limiter for an API gateway handling 50,000 requests per second. Compare algorithms, describe storage, atomicity, and failure behavior.',
    displayText: `Design a distributed API rate limiter for a high-traffic microservices platform.

Requirements:
• Throttle by client IP, API key, or user ID (e.g., max 100 requests/minute per key).
• Return HTTP 429 Too Many Requests with Retry-After when the limit is exceeded.
• Add less than 2ms overhead per request; work across a cluster of API gateway nodes.
• Support configurable rules per endpoint/tier (e.g., free vs paid).

Discuss: algorithm choices, where the limiter runs, data storage and atomicity, clock/synchronization issues, and failure mode when the limiter store is unavailable.`,
    difficulty: 'medium',
    tags: ['system_design', 'nodejs', 'python', 'cloud', 'networks', 'system_design'],
    hints: [
      'Compare fixed window, sliding window log, sliding window counter, token bucket, and leaky bucket.',
      'Execute the check-and-increment atomically in Redis using a Lua script or MULTI/EXEC.',
      'Decide whether to fail open or fail closed if Redis is down — usually fail open with local fallback for availability.',
    ],
    constraints: ['50,000 req/s across the fleet', 'Under 2ms added latency', 'Accurate across multiple gateway nodes'],
    followUps: [
      'Why might a fixed window allow a 2x burst at the boundary?',
      'How do you make the Redis update atomic under concurrency?',
      'What happens if the rate-limit store is down — fail open or closed?',
      'How would you sync limits across regions?',
    ],
    blueprint: [
      'Algorithms: fixed window (simple, boundary burst up to 2x), sliding window log (exact, high memory), sliding window counter (weighted average of current + previous window, good memory/accuracy), token bucket (allows controlled bursts, smooth refill; good default), leaky bucket (smooths output rate, queue/delay semantics).',
      'Placement: in the API gateway as middleware, before hitting downstream services. Embed a lightweight local cache/bucket for hot keys if needed, but global accuracy needs shared state.',
      'Storage: Redis with key = tenant/apiKey + route + window, value = tokens/counter + timestamp. Use TTL so idle keys expire. Redis Cluster shards by key.',
      'Atomicity: a Lua script that refills the bucket/checks the counter and decrements/increments in one operation, or INCR + EXPIRE for simple counters. Avoid read-then-write races.',
      'Response: include X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, and Retry-After on 429. Different rules by tier/route.',
      'Failure modes: if Redis is unreachable, fail open (allow) with local in-memory fallback and alerting, because blocking all traffic is worse; discuss fail-closed for security-critical endpoints. Handle Redis latency spikes with timeouts and circuit breakers.',
      'Multi-region: either route all traffic for a key to a home region, use regional quotas with an aggregate budget, or accept eventually-consistent global limits. Chrony/NTP time or Redis server time avoids client clock skew.',
    ],
  },
  {
    id: 'sd-chat-system',
    title: 'Design a Real-Time Chat System (WhatsApp / Slack)',
    prompt: 'Design a 1:1 and group messaging system supporting millions of concurrent users. Cover connection management, message delivery, receipts, storage, and fanout.',
    displayText: `Design a real-time messaging application supporting 1:1 chats and group channels.

Requirements:
• Low-latency (< 100ms) delivery between online users; offline users receive messages when they reconnect plus push notifications.
• Sent, Delivered, and Read receipts; message history and ordering.
• Media attachments (images, voice notes); end-to-end encryption considerations.
• Support millions of concurrent WebSocket connections and large group channels.

Discuss: connection protocol, gateway/session management, message routing, message broker, storage schema, group fanout, and offline delivery.`,
    difficulty: 'hard',
    tags: ['system_design', 'nodejs', 'react', 'cloud', 'networks'],
    hints: [
      'Map user_id -> (gateway_id, connection_id) in a distributed key-value store so any gateway can route to the user.',
      'Kafka or Redis Pub/Sub can bridge gateway nodes; Cassandra/HBase fits high-write chat history partitioned by (conversation_id, time).',
      'Separate online delivery (push over WebSocket) from offline storage and push notifications.',
    ],
    constraints: ['Millions of concurrent connections', 'Sub-100ms online delivery', 'Messages persisted and ordered per conversation', 'At-least-once delivery with client dedupe'],
    followUps: [
      'Why WebSockets instead of polling? How do you handle reconnects and missed messages?',
      'How do you route a message from a sender on gateway A to a receiver on gateway B?',
      'How do receipts work without exploding write volume in large groups?',
      'How do you order messages and handle duplicates?',
    ],
    blueprint: [
      'Requirements: 1:1 vs group size limits, online/offline semantics, delivery guarantees, ordering, receipts, media, E2E encryption, retention.',
      'Protocol: persistent WebSocket (or MQTT/QUIC) for bidirectional low-latency pushes; HTTP for history/media uploads; long polling as fallback.',
      'Connection layer: stateless-ish WebSocket gateways behind a load balancer; a session service maps user_id -> gateway instance + connection id in Redis (with heartbeats/TTL). On disconnect, remove mapping.',
      'Message flow: sender -> gateway -> message service assigns message_id (Snowflake/timestamp+seq) and conversation seq -> persist -> publish to channel/topic. Recipient gateway consumes and pushes over socket; if recipient offline, store pending + send APNs/FCM push.',
      'Broker: Kafka (durable, partitioned by conversation/user) or Redis Pub/Sub for online fanout with Kafka for persistence; RabbitMQ as an option.',
      'Storage: message table/KV keyed by (conversation_id, seq/time) in Cassandra/DynamoDB/HBase for high write throughput; conversation metadata and membership in SQL/Postgres; media in object store (S3) behind CDN with signed URLs. Clients fetch history by cursor.',
      'Group fanout: small groups fanout-on-write to member inboxes/timelines; huge channels fanout-on-read (or hybrid) to avoid write amplification. Receipts in groups often collapse to "read up to seq" watermarks rather than per-member rows.',
      'Reliability: at-least-once delivery + client dedupe by message_id + idempotency keys; ack/retry + outbox; per-conversation ordering via sequence numbers; push notifications for offline; E2E encryption means server stores ciphertext and routes without reading content.',
    ],
  },
  {
    id: 'sd-news-feed',
    title: 'Design a Social News Feed',
    prompt: 'Design a home feed for a social network where users follow others and see ranked posts. Explain fanout strategies, ranking, caching, and pagination.',
    displayText: `Design the home feed for a social network (like Twitter/X or Instagram).

Requirements:
• Users follow other users and see a feed of their posts, newest or ranked.
• 500M users, 100M daily active users; feed load should be fast (< 200ms p99).
• Posts can include text, images; likes, comments, shares.
• Support celebrity accounts with tens of millions of followers.

Discuss: fanout-on-write vs fanout-on-read (hybrid), feed storage, ranking signals, caching, pagination, and celebrity handling.`,
    difficulty: 'hard',
    tags: ['system_design', 'react', 'cloud', 'ml', 'nodejs'],
    hints: [
      'Fanout-on-write precomputes each user feed in Redis; fanout-on-read merges followees posts at read time. Hybrid handles celebrities.',
      'Cursor-based pagination (score + post_id) is stable and avoids deep offset scans.',
      'Ranking is a separate service/feature pipeline; keep candidate generation and scoring distinct.',
    ],
    constraints: ['500M users, 100M DAU', 'Feed p99 < 200ms', 'Celebrity accounts with 10M+ followers', 'Eventual consistency is acceptable'],
    followUps: [
      'What happens to fanout when a celebrity posts to 50M followers?',
      'How do you paginate ranked feeds without duplicates or skips?',
      'Which signals would you use for ranking, and how do you evaluate it?',
      'How do you handle deleted posts or updated privacy settings?',
    ],
    blueprint: [
      'Requirements: follow graph (asymmetric), feed freshness, ranking vs chronological, post media, pagination, scale and latency.',
      'Two fanout strategies: push/fanout-on-write writes post_id into each follower feed list (fast reads, expensive writes for celebrities); pull/fanout-on-read gathers posts from followees at read time (cheap writes, slower reads).',
      'Hybrid: push for normal users, pull for celebrity accounts (> threshold followers). At read, merge precomputed feed with a few celebrity timelines and rank.',
      'Storage: post content in a wide-column/KV store partitioned by author/time; feed lists in Redis (sorted sets by score/time capped to recent N) or a timeline cache + object storage; follow graph in a graph DB or KV with adjacency lists.',
      'Write path: post service persists post -> fanout service reads followers (possibly async batching) -> pushes post_id into follower feed caches; celebrity posts are not fanned out and are pulled at read.',
      'Read path: fetch feed candidate IDs from cache, hydrate posts (multi-get / batch) filtering blocked/muted/deleted, rank, then apply cursor-based pagination (opaque cursor with last score/id).',
      'Ranking: candidate generation (recent + following + recommended) -> feature extraction (recency, affinity, engagement rates, media type) -> ML model score -> diversity/penalty rules. A/B test online metrics and monitor.',
      'Trade-offs: eventual consistency means deleted/blocked content must be filtered at read or cleaned asynchronously; cache invalidation; hot keys for celebrities; backfill for new users (cold start).',
    ],
  },
  {
    id: 'sd-video-streaming',
    title: 'Design a Video Streaming Platform (YouTube / Netflix)',
    prompt: 'Design video upload, processing, storage, and adaptive streaming at scale. Cover transcoding, CDN delivery, and metadata.',
    displayText: `Design a video streaming platform for user-uploaded videos.

Requirements:
• Users upload videos (up to multi-GB); processing turns uploads into multiple resolutions.
• Viewers stream adaptively with low startup time and buffering; global audience.
• Metadata: title, description, views, likes, comments, recommendations.
• Handle millions of views per day and viral videos.

Discuss: upload flow, transcoding pipeline, storage and CDN, adaptive bitrate streaming, metadata DB, and recommendation hooks.`,
    difficulty: 'hard',
    tags: ['system_design', 'cloud', 'networks', 'react', 'python'],
    hints: [
      'Upload raw video directly to object storage with pre-signed URLs, then trigger an async transcoding pipeline via queue.',
      'Adaptive bitrate: HLS/DASH segments at multiple resolutions/bitrates; CDN caches segments at the edge.',
      'Separate the control plane (metadata/auth) from the data plane (video bytes).',
    ],
    constraints: ['Millions of views/day and viral spikes', 'Low startup latency and smooth playback', 'Global audience', 'Durable storage of original uploads'],
    followUps: [
      'How do you make uploads reliable and fast?',
      'How does adaptive bitrate streaming choose the quality?',
      'How do you handle a viral video causing a sudden traffic spike?',
      'What would you monitor for playback quality?',
    ],
    blueprint: [
      'Upload: client requests a pre-signed URL from the upload service; uploads directly to object storage (S3/GCS) in chunks/multipart with resumable support; upload service records status in metadata DB and emits an event.',
      'Processing pipeline: queue (SQS/Kafka) -> transcoder workers (FFmpeg, spot/autoscaled) produce HLS/DASH segments at multiple resolutions/bitrates, generate thumbnails, extract captions, run moderation, then write outputs to object storage and update metadata. Use idempotent jobs and retries.',
      'Storage: original in cold/archive object storage; transcoded segments + manifests in hot object storage; thumbnails/images behind CDN; metadata in SQL/NoSQL (sharded by video_id) with search index for discovery.',
      'Delivery: CDN with edge caching of segments. Manifest (.m3u8/.mpd) points to segments. Adaptive bitrate player measures bandwidth/buffer and switches quality. Use signed URLs/tokens for access control; range requests for seeking.',
      'Scaling/viral: CDN absorbs most read traffic; origin shielding and tiered caching; pre-warm hot content; separate segment servers from metadata APIs; rate wary of cache misses.',
      'Metadata and engagement: views counted asynchronously (Kafka -> aggregation) with idempotency and anti-fraud; likes/comments in their own stores; recommendation pipeline consumes watch/like events.',
      'Observability: startup time, rebuffer ratio, bitrate distribution, error rates, CDN hit ratio, transcode backlog. Multi-region replication for durability.',
    ],
  },
  {
    id: 'sd-ecommerce',
    title: 'Design an E-Commerce Order & Inventory System',
    prompt: 'Design the backend for an e-commerce checkout: catalog, cart, inventory reservation, payment, and order state machine. Focus on correctness under concurrency.',
    displayText: `Design the backend for an e-commerce platform's checkout and order flow.

Requirements:
• Users browse products, add to cart, and place orders with payment.
• Inventory must never be oversold, even during flash sales with high concurrency.
• Orders have a clear state machine (created, payment pending, paid, shipped, cancelled, refunded).
• Handle payment failures, retries, and idempotency; send order confirmations.

Discuss: data model, inventory reservation, concurrency control, payment integration, consistency (transactions/outbox), and scaling reads.`,
    difficulty: 'hard',
    tags: ['system_design', 'sql', 'java', 'python', 'nodejs', 'cloud'],
    hints: [
      'Prevent overselling with atomic conditional updates (UPDATE ... WHERE stock >= qty) or SELECT ... FOR UPDATE, or a reservation service with TTL.',
      'Model orders as a state machine driven by events; make payment/checkout idempotent with idempotency keys.',
      'Use the transactional outbox pattern to reliably publish events (emails, inventory updates) alongside DB commits.',
    ],
    constraints: ['No overselling under flash-sale concurrency', 'Exactly-once effects for payments/orders', 'Read-heavy catalog traffic', 'High availability'],
    followUps: [
      'How exactly do you prevent two users buying the last item?',
      'What happens if payment succeeds but your service crashes before updating the order?',
      'How do you handle retries and duplicate payment webhooks?',
      'How would you design flash-sale traffic spikes?',
    ],
    blueprint: [
      'Services: catalog (read-heavy, cache/CDN), cart (Redis or DB keyed by user), inventory, order, payment, notification. Can start as a modular monolith with clear boundaries.',
      'Data model: products, SKUs, inventory(sku_id, available, reserved, version), orders(id, user_id, status, total, idempotency_key), order_items, payments, outbox_events.',
      'Oversell prevention: in SQL, UPDATE inventory SET available = available - :qty WHERE sku_id = :id AND available >= :qty; check affected rows = 1 inside a transaction. Alternatives: SELECT ... FOR UPDATE, optimistic locking with version, or Redis atomic decrement + async reconciliation. Reservations expire with TTL for unpaid carts.',
      'Order flow: checkout validates cart and idempotency key -> reserve inventory -> create order (PAYMENT_PENDING) -> call payment provider (or redirect) -> payment webhook/callback verifies signature and idempotency -> mark PAID, capture, emit OrderPaid via outbox -> decrement reservation/stock. On failure/timeout, release reservation and mark CANCELLED/FAILED.',
      'Idempotency & consistency: unique idempotency key per checkout attempt; payment webhooks deduped by event id; transactional outbox ensures events are published if and only if the DB transaction commits; consumers idempotent.',
      'Read scaling: catalog caching (Redis/CDN), read replicas, search index (Elasticsearch) for queries; inventory reads not cached aggressively (or short TTL with validation at write).',
      'Flash sales: virtual waiting room/rate limiting, queue-based order intake, pre-warmed inventory, per-SKU rate limits, async processing, degrade gracefully.',
      'Reliability/observability: saga/compensation for cross-service steps, monitoring order-state stuck counts, reconciliation jobs, alerting on payment mismatches, audit logs.',
    ],
  },
  {
    id: 'sd-notifications',
    title: 'Design a Notification System (Email / SMS / Push)',
    prompt: 'Design a notification service that sends email, SMS, and push notifications reliably with preferences, retries, and rate limiting.',
    displayText: `Design a multi-channel notification system (email, SMS, mobile push, in-app).

Requirements:
• Other services request notifications via an API or events (e.g., order shipped, password reset).
• Users have channel preferences and can opt out; do not spam.
• Reliable delivery with retries; avoid duplicates; track delivery status.
• Support templating, localization, scheduling, and rate limiting per user/provider.
• Handle millions of notifications per day.

Discuss: architecture, queues, provider integration, retries/idempotency, preferences, and observability.`,
    difficulty: 'medium',
    tags: ['system_design', 'nodejs', 'python', 'cloud', 'behavioral'],
    hints: [
      'Decouple ingestion (API/event) from delivery with a queue per channel; workers call providers with retries and exponential backoff.',
      'Store notification requests with an idempotency key and delivery status; dedupe inside a window.',
      'User preferences and quiet hours are checked before fanout; rate limits per user and per provider.',
    ],
    constraints: ['Millions per day', 'Retries without duplicate sends', 'Respect opt-outs and quiet hours', 'Provider failover'],
    followUps: [
      'How do you prevent duplicate emails when a queue message is redelivered?',
      'How do you safely retry a failed SMS?',
      'How do you handle a provider outage?',
      'How do you design templates and localization?',
    ],
    blueprint: [
      'Ingest: notification API / event consumers validate request (user, template, channel, data, idempotency key) and write a notification record (status QUEUED) + publish to queue.',
      'Preferences: preferences service stores per-user channel opt-ins, quiet hours, locale; checked before enqueue or at send time; transactional vs marketing categories.',
      'Routing/fanout: preference + severity decide channels; topic queues per channel (email/SMS/push/in-app) so slow providers do not block others.',
      'Delivery workers: render template (handlebars/MJML, i18n), call provider (SES/SendGrid, Twilio, FCM/APNs) with timeouts; store provider message id and status. Retries with exponential backoff + jitter on transient failures; dead-letter queue after max attempts; circuit breaker and failover provider.',
      'Idempotency/dedupe: store dedupe key; workers use conditional status transitions (QUEUED -> SENDING) so redelivered messages don’t send twice; providers may still duplicate on network timeouts, so include correlation/idempotency where supported.',
      'Rate limiting: per-user and per-provider token buckets to respect provider quotas and avoid spam; digest/batch low-priority notifications.',
      'Observability: delivery funnel metrics per channel/provider (queued/sent/delivered/bounced/failed), latency, provider error rates, DLQ depth; alerts on dropped SLOs. Webhooks update delivery status.',
      'Data retention: store content/metadata for a bounded period; PII protection and audit logging.',
    ],
  },
  {
    id: 'sd-search-autocomplete',
    title: 'Design Search Autocomplete (Typeahead)',
    prompt: 'Design a low-latency search autocomplete system that returns the top 10 suggestions as a user types. Cover data structures, ranking, freshness, and caching.',
    displayText: `Design the autocomplete/typeahead service for a large search product.

Requirements:
• As the user types each character (debounced ~100ms), return the top 10 suggestions in < 50ms.
• Suggestions are ranked by popularity and can be personalized/bootstrapped.
• New queries and trending topics should appear quickly (near real time).
• 100M queries/day, peak 50k requests/second; tolerate typos? (prefix search first, typo tolerance optional).

Discuss: data structures (trie), prefix queries, ranking, aggregation pipeline, caching/CDN, sharding, and freshness.`,
    difficulty: 'medium',
    tags: ['system_design', 'dsa', 'react', 'ml', 'python', 'nodejs'],
    hints: [
      'A trie (prefix tree) with top-k cached at each node supports O(prefix length) lookups; shard by prefix or hash.',
      'Build aggregate query counts from logs via a streaming pipeline; periodically rebuild/update trie snapshots.',
      'Serve static trie snapshots from memory via read replicas; layer Redis/CDN caching for hot prefixes.',
    ],
    constraints: ['p99 < 50ms', '50k requests/s peak', 'Near-real-time trending updates', 'Top 10 results per prefix'],
    followUps: [
      'How do you update the trie when new trending queries appear?',
      'How do you shard a trie across many machines?',
      'How would you add personalization or typo tolerance?',
      'How do you filter offensive or unsafe suggestions?',
    ],
    blueprint: [
      'Requirements: prefix match, top-k by popularity, latency budget, freshness, safety filtering, scale, personalization optional.',
      'Offline pipeline: query logs -> Kafka -> aggregation (counts per query per time window, decay old counts) -> snapshot builder produces a compact trie where each node stores top-k query IDs and scores. Periodically publish snapshots (e.g., every few minutes) with versioning; incremental updates for trending terms.',
      'Serving: trie shards loaded in memory; route a prefix to shard(s). Option A: shard alphabetically by prefix range so a prefix maps to one/few shards; Option B: replicate the whole trie if it fits (compressed trie). Node service walks to prefix node and returns top-k, with safety filter and maybe personalization re-rank.',
      'Caching: cache hot prefix results in Redis/CDN with short TTL; precompute top prefixes; use Bloom/filter for safety lists.',
      'Scale: stateless query servers behind LB, horizontal read replicas; write path is offline snapshot deployment; autoscaling for peak traffic.',
      'Freshness: streaming counts update trending candidates; fast-path overlay for breaking topics; atomic swap of trie snapshot; fallback to older snapshot on failure.',
      'Trade-offs: trie with top-k at every node multiplies memory (top-k × nodes) — alternative is storing counts at nodes and computing top-k at query time, or a fixed-depth index. Typo tolerance via edit distance/character n-gram index adds latency; keep optional.',
    ],
  },
  {
    id: 'sd-file-storage',
    title: 'Design a Cloud File Storage Service (Dropbox / Google Drive)',
    prompt: 'Design a file storage and sync service with upload/download, folder hierarchy, sharing, and multi-device sync. Focus on storage, metadata, and conflict handling.',
    displayText: `Design a cloud file storage and sync service (like Dropbox or Google Drive).

Requirements:
• Users upload, download, move, delete, and share files/folders; file versioning.
• Desktop/mobile clients sync changes across devices; handle concurrent edits.
• Files can be large (GBs) and deduplicated; 100M users, petabytes of storage.
• Sharing permissions and secure signed URLs; offline access.

Discuss: chunking, object storage, metadata DB, sync protocol, delta sync, conflicts, and deduplication.`,
    difficulty: 'hard',
    tags: ['system_design', 'cloud', 'os', 'networks', 'nodejs', 'python'],
    hints: [
      'Store file bytes in object storage; store file/folder metadata and version graph in a relational DB.',
      'Split files into chunks (e.g., 4MB), hash chunks for deduplication, and only upload changed chunks.',
      'Sync via a notification/journal service: clients long-poll or use WebSocket for changes; resolve conflicts with versions/rename copies.',
    ],
    constraints: ['Petabyte scale; large files', 'Multi-device sync near real time', 'No data loss; versioning', 'Bandwidth-efficient uploads'],
    followUps: [
      'How do you avoid re-uploading a 1GB file when only part of it changed?',
      'How do two devices editing the same file get reconciled?',
      'How do sharing permissions work when a link is revoked?',
      'How do you ensure data durability?',
    ],
    blueprint: [
      'Storage plane: object storage (S3) for chunk blobs; chunking (e.g., 4MB) with content hashes (SHA-256); dedupe by hash across users or per-account; metadata DB (SQL or distributed KV) for file/folder tree, versions, ownership, permissions.',
      'Metadata model: namespaces/users, folders (parent_id, name), files (current version), file_versions (version_id, size, mtime, chunk list), chunks (hash, size, refcount), shares (resource, grantee, permission), device sync cursors.',
      'Upload: client requests upload session -> server returns chunk upload URLs (signed, pre-signed to object storage) -> client uploads only missing chunks (server checks hashes) -> commit creates new version atomically and updates journal.',
      'Download/sync: metadata journal per user/namespace with monotonically increasing cursor; clients call /changes?cursor=... or hold long-poll/WebSocket; download changed blocks on demand; cache locally.',
      'Conflict handling: optimistic versioning; if two devices commit from same base version, first wins and second produces a conflicted copy (Dropbox style) or merge if text; file operations idempotent with client-generated IDs.',
      'Sharing/security: ACLs on resources; signed URLs with short TTL for downloads; permission checks at metadata layer; revocation checked when issuing signed URLs; encryption at rest/in transit; per-user/account isolation.',
      'Durability/scale: object storage replication/erasure coding, multi-AZ; metadata DB sharded by user_id; rate limiting and quotas; background garbage collection of unreferenced chunks; audit log.',
    ],
  },
  {
    id: 'sd-job-queue',
    title: 'Design a Distributed Job / Task Scheduler',
    prompt: 'Design a distributed job queue that runs background tasks reliably at scale. Cover producer/consumer, retries, delayed jobs, priorities, and exactly-once effects.',
    displayText: `Design a distributed background job scheduler and worker system (like Sidekiq / Celery / SQS workers).

Requirements:
• Producers enqueue jobs (send email, process image, generate report) with optional delay and priority.
• Workers run jobs concurrently across many machines; jobs must not be lost if a worker crashes.
• At-least-once delivery with idempotent handlers; retries with exponential backoff and a dead-letter queue.
• Visibility for job status, progress, and failures; support scheduled/cron jobs and rate limits.

Discuss: queue storage, leasing/visibility timeout, worker lifecycle, retries, ordering/priorities, and exactly-once effects.`,
    difficulty: 'medium',
    tags: ['system_design', 'python', 'nodejs', 'cloud', 'os', 'java'],
    hints: [
      'Use a durable queue or a database table with visibility/lease timeouts so crashed workers’ jobs are re-claimed.',
      'Retries with exponential backoff + jitter and a max attempt count; move poison messages to a DLQ.',
      'Idempotency keys make at-least-once delivery safe for side effects.',
    ],
    constraints: ['No lost jobs on worker crash', 'Horizontal worker scaling', 'Delayed and priority jobs', 'Retry/backoff + DLQ'],
    followUps: [
      'How do you make sure a job isn’t processed by two workers at the same time?',
      'What happens if a worker takes longer than the visibility timeout?',
      'How would you implement delayed jobs?',
      'How do you handle jobs that always fail?',
    ],
    blueprint: [
      'Core: queue/broker (Redis Streams, RabbitMQ, SQS, or DB-backed) + stateless worker pool + scheduler for delayed/cron jobs.',
      'Visibility/leasing: consumer reserves a job with a lease/visibility timeout; on ack the job is deleted/completed; if the worker crashes, lease expires and another worker can reclaim it. Heartbeat extends lease for long jobs.',
      'Retries: attempt counter stored with job; on failure re-enqueue with exponential backoff + jitter; after max attempts move to DLQ with error details; alerting on DLQ depth.',
      'Delayed/cron: delayed queue sorted by run-at (Redis ZSET or DB index) promoted to ready queue by a scheduler; idempotent scheduler using leader election/locks.',
      'Priorities & fairness: multiple queues by priority; weighted round-robin consumers; per-tenant rate limits to avoid noisy neighbors.',
      'Idempotency: worker handlers dedupe by job idempotency key / unique constraint; at-least-once means handlers must be safe to retry. Outbox pattern for enqueueing alongside DB transactions.',
      'Observability: queue depth, latency percentiles, success/failure rates, retries, worker heartbeats; dashboards/alerts; admin UI for requeue/cancel.',
      'Trade-offs: strict FIFO ordering vs parallel processing (partitioned queues guarantee order per partition); push vs pull workers.',
    ],
  },
  {
    id: 'sd-frontend-architecture',
    title: 'Design the Frontend Architecture of a Large Dashboard / Feed',
    prompt: 'Design the frontend architecture for a data-heavy dashboard or infinite feed used by millions of users. Cover rendering, state, data fetching, performance, and resilience.',
    displayText: `Design the frontend architecture for a large, data-heavy web application (e.g., an analytics dashboard or infinite social feed).

Requirements:
• Fast first meaningful paint and smooth interactions on mid-range mobile devices.
• Many widgets/feeds with independent loading, caching, and error states.
• Real-time updates (notifications, live counters) without janking the UI.
• Accessible (keyboard, screen readers, reduced motion) and SEO-friendly marketing pages.
• Large team; consistent design system.

Discuss: rendering strategy (CSR/SSR/SSG/RSC), component architecture, state management, data fetching/caching, code splitting, performance budgets, and failure handling.`,
    difficulty: 'medium',
    tags: ['react', 'javascript', 'typescript', 'system_design', 'cloud'],
    hints: [
      'Use SSR/SSG or React Server Components for fast first paint and SEO; hydrate only interactive islands and lazy-load heavy widgets.',
      'Separate server state (cache library) from UI state; avoid global stores for everything.',
      'Set a performance budget (LCP, INP, CLS) and enforce with bundle analysis and real-user monitoring.',
    ],
    constraints: ['Smooth on mid-range mobile', 'Many independent data widgets', 'Real-time updates', 'Accessible and maintainable by a big team'],
    followUps: [
      'How do you decide between Server Components, SSR, and client-side fetching for a widget?',
      'How do you prevent one slow API from blocking the whole page?',
      'How do you manage state across a large app without prop drilling?',
      'How would you handle a real-time counter without re-rendering the entire page?',
    ],
    blueprint: [
      'Rendering: marketing/SEO pages SSG/ISR; app shell SSR/RSC; interactive widgets client components loaded lazily with Suspense boundaries and skeletons. Route-level code splitting.',
      'Component architecture: design system primitives -> feature modules; colocate components/hooks/tests; server components fetch data on the server where possible to avoid waterfalls; keep client components small.',
      'Data fetching: a server-state library (React Query/SWR) with stale-while-revalidate caching, request dedupe, retries/backoff, AbortController on unmount; GraphQL/BFF or aggregated REST endpoints to avoid N+1 waterfalls; pagination/infinite scroll with cursor.',
      'State: local component state -> lifted state -> context for low-frequency global UI (theme/auth) -> small external store (Zustand/Redux) for complex cross-cutting state; server data stays in cache. Derive state where possible.',
      'Performance: virtualize long lists, memoize expensive computations/components, split bundles, preload critical assets, image optimization/responsive srcset, avoid layout shift, web workers for heavy work; measure Core Web Vitals (LCP, INP, CLS) and use RUM + bundle budgets.',
      'Real-time/resilience: WebSocket/SSE with backoff reconnect; batch/throttle updates; error boundaries per widget; retry UI; offline/optimistic updates; graceful degradation when APIs fail.',
      'Accessibility & i18n: semantic HTML, focus management, ARIA where needed, keyboard nav, color contrast, reduced motion, localized formatting.',
    ],
  },
  {
    id: 'sd-rag-system',
    title: 'Design a RAG Knowledge Assistant (LLM + Retrieval)',
    prompt: 'Design a retrieval-augmented generation system that answers questions over a company’s private documents. Cover ingestion, embeddings, retrieval, evaluation, and safety.',
    displayText: `Design a RAG (Retrieval-Augmented Generation) assistant that answers employee/customer questions using private documents.

Requirements:
• Ingest PDFs, docs, tickets, and wikis; keep an index up to date as documents change.
• For a question, retrieve relevant passages and generate a grounded answer with citations.
• Low latency (< 3s), access control per document/user, and guardrails against hallucination and prompt injection.
• Evaluate answer quality continuously.

Discuss: ingestion/chunking, embeddings and vector search, hybrid retrieval and re-ranking, prompt construction, evaluation, access control, and cost/latency.`,
    difficulty: 'hard',
    tags: ['ml', 'python', 'system_design', 'cloud', 'nodejs'],
    hints: [
      'Chunk documents into overlapping passages (e.g., 300-800 tokens) with metadata; embed and store in a vector index (HNSW/IVF).',
      'Hybrid retrieval (BM25 + vector) with a cross-encoder re-ranker improves relevance; enforce ACL filters before returning passages.',
      'Evaluate retrieval (recall@k) and generation (faithfulness, answer relevance) separately using a labeled eval set.',
    ],
    constraints: ['Grounded answers with citations', 'Sub-3s response', 'Per-user document permissions', 'Fresh index within minutes of doc changes'],
    followUps: [
      'How do you choose chunk size and overlap? What can go wrong?',
      'Why combine keyword search with vector search?',
      'How do you prevent the model from answering when retrieval finds nothing relevant?',
      'How do you evaluate a RAG system before and after changes?',
    ],
    blueprint: [
      'Ingestion: connectors pull documents -> parse (PDF/HTML/Markdown) -> clean -> chunk (semantic/sliding window with overlap) -> attach metadata (doc_id, title, url, section, acl_groups, updated_at, content_hash) -> embed with an embedding model -> upsert into vector store; delete/replace stale chunks on document updates. Store raw chunks + metadata in a searchable store.',
      'Retrieval: embed the query -> hybrid retrieval: vector ANN (HNSW) top-k + BM25 keyword top-k -> merge -> optional cross-encoder re-rank top 20 to top 5. Apply ACL filter on user/group before returning chunks. Query rewriting for conversational follow-ups.',
      'Generation: build prompt with system instructions (answer only from context, cite chunk ids, say "I do not know" if insufficient), conversation history summary, and numbered context passages. Stream response. Optionally cite document links. Keep max context bounded.',
      'Guardrails/security: enforce document-level authorization; prompt-injection defenses (treat retrieved text as untrusted data, delimit context); output filtering; rate limiting; PII redaction; audit logs. Do not let the model call tools without authorization.',
      'Evaluation: golden set of questions with expected passages/answers; retrieval metrics recall@k, MRR, nDCG; generation metrics faithfulness/groundedness, answer relevance, citation accuracy; LLM-as-judge plus human spot checks; track regressions on every prompt/model/index change; collect user feedback.',
      'Freshness & ops: event-driven re-index on document change; versioned index with blue/green switch or aliasing; caching embeddings and frequent queries; monitor retrieval latency, token usage, cost per query.',
      'Cost/latency: smaller/fast model for query rewrite, re-ranker optional or cached, prompt caching, streaming, top-k tuning; batch embedding at ingest.',
    ],
  },
  {
    id: 'sd-saas-db',
    title: 'Design a Multi-Tenant SaaS Database & Schema',
    prompt: 'Design the data layer for a multi-tenant B2B SaaS application. Cover tenancy model, schema design, indexing, scaling, and data isolation.',
    displayText: `Design the database architecture for a multi-tenant B2B SaaS product (e.g., project management or CRM).

Requirements:
• Thousands of tenant organizations; each has users, projects, tasks, comments, attachments.
• Strong tenant isolation — a tenant must never see another tenant’s data.
• Read-heavy dashboards and search; some tenants are much larger than others.
• Support per-tenant backups/export and GDPR deletion.

Discuss: tenancy models (shared schema vs schema-per-tenant vs DB-per-tenant), key design, indexing strategy, scaling (replicas, partitioning/sharding), isolation enforcement, and migration strategy.`,
    difficulty: 'medium',
    tags: ['sql', 'system_design', 'backend', 'cloud'],
    hints: [
      'Shared schema with tenant_id on every table + composite indexes starting with tenant_id is the common default; database- or schema-per-tenant for large/regulated customers.',
      'Enforce isolation in the application/repository layer and consider Row-Level Security (RLS) in PostgreSQL as defense in depth.',
      'Hot large tenants can be isolated to dedicated shards/databases to avoid noisy neighbors.',
    ],
    constraints: ['Strong tenant isolation', 'Read-heavy dashboards', 'Noisy neighbors controlled', 'Per-tenant export and deletion'],
    followUps: [
      'How do you ensure a query can never accidentally omit the tenant filter?',
      'How would you index the tasks table for common dashboard queries?',
      'What happens when one tenant grows 100x larger than the average?',
      'How do you handle schema migrations across thousands of tenants?',
    ],
    blueprint: [
      'Tenancy models: shared schema (tenant_id column everywhere, pooled DB — cost-efficient, needs strict query discipline), schema-per-tenant (better isolation, migration fan-out overhead), DB-per-tenant (strongest isolation, noisy-neighbor control, higher ops cost). Common hybrid: pooled by default, dedicated DB for enterprise/large tenants.',
      'Schema: tenant_id on every tenant-owned table; composite primary keys or unique constraints like (tenant_id, id); composite indexes beginning with tenant_id, e.g. (tenant_id, project_id, status, due_date) for dashboards; foreign keys include tenant scope where possible.',
      'Isolation enforcement: repository/data-access layer requires tenant context; PostgreSQL Row-Level Security policies using current_setting(tenant_id) as defense in depth; automated tests that probe cross-tenant access; avoid dynamic SQL without tenant predicate.',
      'Scaling reads: caching dashboards, read replicas, materialized views/aggregates; search via external index with tenant filter. Scale writes with table partitioning by tenant_id or time for large tables.',
      'Large tenants: monitor per-tenant usage; migrate noisy tenants to dedicated schema/DB/shard using tenant routing in the app/connection layer; connection pooling with PgBouncer.',
      'Operations: online schema migrations (expand/contract, backfills in batches), per-tenant export jobs; GDPR deletion by tenant/user with cascading/async deletion and audit trail; backups/PITR; tenant-scoped encryption keys optional.',
      'Trade-offs: shared schema simplicity vs isolation; schema-per-tenant migration orchestration; cost vs blast radius.',
    ],
  },
  {
    id: 'sd-cicd-kubernetes',
    title: 'Design a CI/CD & Kubernetes Deployment Pipeline',
    prompt: 'Design a CI/CD pipeline and Kubernetes deployment strategy for a microservices product. Cover build, test, deploy, rollback, secrets, and observability.',
    displayText: `Design the CI/CD and deployment architecture for a team running a microservices product on Kubernetes.

Requirements:
• Multiple services deployed many times per day with zero downtime.
• Automated build, tests, security scans, image signing, and immutable artifacts.
• Progressive delivery (canary/blue-green) with automatic rollback on bad metrics.
• Manage environments (dev/staging/prod) and secrets safely; infrastructure as code.

Discuss: pipeline stages, artifact management, Kubernetes deployment objects, release strategy, rollback, secrets, and monitoring.`,
    difficulty: 'hard',
    tags: ['cloud', 'system_design', 'os', 'networks'],
    hints: [
      'Build once, deploy many: produce an immutable container image tagged by git SHA, promote the same artifact through environments.',
      'Use readiness/liveness probes, rolling updates or canary (Argo Rollouts/Flagger) with metric analysis for automatic rollback.',
      'Store secrets in a secret manager (not in git); inject via CSI/External Secrets; use IaC (Terraform) for cloud resources.',
    ],
    constraints: ['Zero-downtime deploys', 'Fast rollback', 'Secrets never in source control', 'Many deploys per day'],
    followUps: [
      'How does Kubernetes perform a rolling update without dropping requests?',
      'What metrics would trigger an automatic canary rollback?',
      'How do you manage database migrations with zero-downtime deploys?',
      'How do you secure the supply chain (dependencies, images, secrets)?',
    ],
    blueprint: [
      'CI stages: lint + unit tests -> build container image (multi-stage, pinned base, non-root) -> vulnerability scan (Trivy/Snyk) -> SBOM + image signing (cosign) -> push to registry tagged with immutable git SHA -> integration/e2e tests -> publish deploy manifest/helm chart.',
      'CD: GitOps (Argo CD/Flux) syncs desired manifests from git to clusters; environments dev -> staging -> prod via promotion (same image digest). Manual approval gate for prod optional.',
      'Kubernetes objects: Deployment + ReplicaSet with rollingUpdate maxUnavailable/maxSurge, readiness/liveness/startup probes, resource requests/limits, HPA, PodDisruptionBudget, Service, Ingress/Gateway, ConfigMap/Secret (external secret operator).',
      'Zero-downtime: readiness gates ensure new pods only receive traffic when ready; graceful shutdown (SIGTERM, preStop sleep, terminationGracePeriod) to drain connections; avoid breaking schema changes (expand/contract migrations).',
      'Progressive delivery: canary with Argo Rollouts/Flagger sending small % traffic, analyze metrics (error rate, latency, saturation) from Prometheus, auto-promote or rollback; blue-green as alternative. Feature flags decouple deploy from release.',
      'Rollback: kubectl/argo rollback to previous ReplicaSet/image digest; database migrations must be backward compatible for at least one version.',
      'Security: least-privilege CI tokens, OIDC to cloud instead of static keys, secret manager integration, image signing/verification, network policies, RBAC, least-privilege service accounts, dependency scanning.',
      'Observability: cluster and app metrics (Prometheus/Grafana), structured logs (Loki/ELK), traces (OpenTelemetry), alerts/SLOs, deploy markers on dashboards.',
    ],
  },
  {
    id: 'sd-cdn-api-gateway',
    title: 'Design a CDN & API Gateway Edge Layer',
    prompt: 'Design an edge layer that combines CDN caching for static content with API gateway concerns (routing, auth, rate limiting, TLS) for a global application.',
    displayText: `Design an edge/CDN + API gateway layer for a global application.

Requirements:
• Serve static assets and cacheable API responses from edge locations close to users.
• Terminate TLS, route requests to services, authenticate (JWT/API keys), rate limit, and add CORS/security headers.
• Handle traffic spikes and DDoS; origin protection; observability per route.
• Config changes should roll out safely and quickly.

Discuss: CDN vs API gateway responsibilities, caching strategy, TLS, routing, auth, rate limiting, DDoS mitigation, and configuration/observability.`,
    difficulty: 'medium',
    tags: ['networks', 'cloud', 'system_design', 'nodejs'],
    hints: [
      'CDN caches static/cacheable content at edge PoPs; API gateway handles dynamic, authenticated API routing and policy.',
      'Use L4 vs L7 load balancing; health checks; origin failover and shielding to protect backends.',
      'Cache keys include method, path, query, and Vary headers (Accept-Encoding, Authorization if needed); respect Cache-Control/ETag.',
    ],
    constraints: ['Global low latency', 'DDoS resilience', 'Secure TLS and auth', 'Safe fast config rollout'],
    followUps: [
      'Which responses are safe to cache at the edge, and for how long?',
      'How would you authenticate requests at the edge without hitting a central service every time?',
      'How do you roll out a bad gateway config safely?',
      'How do you protect origins from a DDoS attack?',
    ],
    blueprint: [
      'Architecture: DNS (GeoDNS/anycast) -> CDN PoPs for static assets and edge-cacheable GETs -> API gateway tier (regional, HA) for dynamic APIs -> load balancers -> services. WAF at the edge.',
      'TLS: terminate at edge with managed certs (ACME) or TLS passthrough; support HTTP/2/HTTP3; HSTS. Keep ALB/NLB L4 vs L7 trade-offs in mind.',
      'Caching: static assets immutable with content hashes + long max-age; API responses cacheable only when safe (public GET, explicit Cache-Control, Vary). Use ETag/If-None-Match; purge via API on updates; stale-while-revalidate. Edge cache key design.',
      'API gateway: path/host routing, header rewrites, request validation, JWT verification (JWKS cached locally with short TTL), API key lookup, CORS, security headers, request size/time limits, rate limiting (local token bucket + distributed Redis for global quotas), canary routing and feature flags.',
      'Resilience: multi-region active-active/active-passive, health checks, circuit breaking/timeouts/retries with jitter, origin shielding, connection pooling, DDoS protection (anycast, WAF, rate limits, SYN cookies) and autoscaling.',
      'Config management: declarative IaC/gateway config in git, CI validation/schema checks, staged rollout (canary region) with automatic rollback on error metrics; versioned config and audit trail.',
      'Observability: access logs, per-route latency/error/throughput, cache hit ratio, 5xx and 429 rates, tracing headers propagations. Sample logs at high volume.',
    ],
  },
  {
    id: 'sd-incident-process',
    title: 'Design an Incident Response & On-Call Process',
    prompt: 'Design the incident response and on-call process for a 20-engineer product team. Cover severity levels, roles, communication, tooling, blameless postmortems, and burnout prevention.',
    displayText: `Design the incident response and on-call process for a 20-engineer SaaS product team.

Requirements:
• 24/7 coverage for production services without burning out engineers.
• Clear severity levels, roles, escalation paths, and communication to customers.
• Blameless postmortems with tracked action items that actually get fixed.
• Good tooling: alerting, runbooks, status page, incident channel.

Discuss: on-call rotation, alert quality, incident roles (commander, comms lead), severity definitions, postmortem process, and metrics to track.`,
    difficulty: 'medium',
    tags: ['behavioral', 'cloud', 'system_design'],
    hints: [
      'Define sev1/sev2/sev3 with response times and communication expectations; only page for customer-impacting symptoms.',
      'Rotate primary/secondary weekly, compensate on-call, and track page volume; if pages are noisy, fix alerts rather than blaming responders.',
      'Run blameless postmortems with clear owners and deadlines for action items, reviewed in a regular ops review.',
    ],
    constraints: ['Sustainable 24/7 on-call', 'Fast detection and mitigation', 'Clear customer communication', 'Action items actually completed'],
    followUps: [
      'How do you decide what deserves a page versus a ticket?',
      'What should a postmortem document contain?',
      'How do you measure whether the incident process is improving?',
      'Walk me through your actions in the first 10 minutes of a Sev1.',
    ],
    blueprint: [
      'Severity levels: Sev1 (major customer impact/data loss, all hands, immediate page, exec/stakeholder update); Sev2 (partial degradation, on-call + team lead, 1h updates); Sev3 (minor, business hours ticket).',
      'Roles: Incident Commander (coordinates, not debugging), Communications Lead (status page/customer updates), Subject Matter Experts; clear handoff. On-call primary/secondary with documented escalation path and contact info.',
      'Detection & alerting: SLO-based symptom alerts (burn rate), synthetic checks, dashboards; page only for urgent customer-impacting symptoms; everything else to tickets/digest. Alert ownership and regular review of noisy alerts.',
      'Lifecycle: detect -> acknowledge (SLO e.g., 5 min) -> assess severity -> open incident channel + status page -> mitigate first (rollback, feature flag, failover) -> resolve -> communicate -> postmortem.',
      'Tooling: PagerDuty/Opsgenie (or similar) escalation policies, runbooks linked from alerts, status page, incident Slack channel, timeline capture, deployment markers.',
      'Postmortem: blameless, within 48-72h; timeline, impact, root cause(s), what went well/poorly, action items with owner + due date + priority; review in ops review; track completion.',
      'Sustainability & metrics: fair compensated rotation, handover notes, no-pager-after-hours for non-urgent, cap consecutive on-call weeks; track MTTA/MTTD/MTTR, page volume per shift, % incidents with postmortem, action item completion rate, repeat incident rate.',
    ],
  },
];

const DESIGN_BY_ID = new Map(SYSTEM_DESIGN_BANK.map((q) => [q.id, q]));

export function getSystemDesignQuestionById(id: string): KnowledgeSystemDesignQuestion | undefined {
  return DESIGN_BY_ID.get(id);
}
