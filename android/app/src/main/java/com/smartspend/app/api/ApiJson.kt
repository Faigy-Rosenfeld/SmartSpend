package com.smartspend.app.api

import kotlinx.serialization.json.Json

/**
 * The one Json configuration the app uses for API bodies (ADR-0011, ADR-0012). Later cards (Retrofit converter,
 * error parsing, tests) reuse this instance; nothing else builds its own.
 *
 * - `ignoreUnknownKeys = true`: ADR-0012 treats added response fields as backward-compatible, so a client must
 *   tolerate fields it does not know.
 * - Everything else keeps the kotlinx.serialization defaults: strict enums, `explicitNulls = true`, defaults not
 *   encoded. No serializers module: the generated `@Contextual` enum properties decode with the enum class's own
 *   serializer (proved by ApiModelDecodeTest).
 */
val ApiJson: Json = Json { ignoreUnknownKeys = true }
