package com.smartspend.app.auth

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Why the user is signed out; the sign-in screen shows a Hebrew message for the last two. */
enum class SignOutReason { NONE, SESSION_EXPIRED, SERVER_LOGOUT_FAILED }

sealed interface SessionState {
    data object SignedIn : SessionState

    data class SignedOut(val reason: SignOutReason = SignOutReason.NONE) : SessionState
}

/**
 * The one owner of "is the user signed in". A stored token means signed in; the server decides when it expires.
 * The token is decrypted once and kept in memory, so a request does not run a Keystore decryption. Every change is
 * synchronized, so a late 401 for an old token can never wipe a newer sign-in.
 */
@Singleton
class SessionManager @Inject constructor(private val store: SessionStore) {
    private var current: String? = store.token()
    private val _state = MutableStateFlow<SessionState>(
        if (current != null) SessionState.SignedIn else SessionState.SignedOut(),
    )
    val state: StateFlow<SessionState> = _state.asStateFlow()

    @Synchronized
    fun token(): String? = current

    @Synchronized
    fun signIn(token: String) {
        store.save(token)
        current = token
        _state.value = SessionState.SignedIn
    }

    @Synchronized
    fun signOut(reason: SignOutReason = SignOutReason.NONE) {
        store.clear()
        current = null
        _state.value = SessionState.SignedOut(reason)
    }

    /**
     * A protected call sent with [sentToken] came back 401 AUTH_UNAUTHENTICATED (AC-01.12). Ends the session only if
     * that token is still the current one, in one atomic step. Returns whether the session was ended.
     */
    @Synchronized
    fun expireIfCurrent(sentToken: String): Boolean {
        if (current != sentToken) return false
        signOut(SignOutReason.SESSION_EXPIRED)
        return true
    }

    /** Ends the session as expired without a token check (used by tests that simulate the server's answer). */
    fun expire() = signOut(SignOutReason.SESSION_EXPIRED)
}
