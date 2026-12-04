package com.pulse.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.pulse.app.data.ApiClient
import com.pulse.app.data.AuthRequest
import com.pulse.app.data.ListenerDto
import com.pulse.app.data.StartCallRequest
import com.pulse.app.data.TopupRequest
import com.pulse.app.data.UserDto
import com.pulse.app.data.VerifyRequest
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

sealed class AuthUiState {
    object Idle : AuthUiState()
    object Loading : AuthUiState()
    data class OtpSent(val phone: String, val devOtp: String?) : AuthUiState()
    data class LoggedIn(val user: UserDto) : AuthUiState()
    data class Error(val message: String) : AuthUiState()
}

sealed class CallUiState {
    object Idle : CallUiState()
    object Starting : CallUiState() // Prevents double-tap
    data class InCall(
        val callId: String,
        val listenerName: String,
        val elapsedSeconds: Int,
        val currentMinute: Int,
        val billedMinutes: Int,
        val balance: Int,
        val isHeartbeatSending: Boolean = false
    ) : CallUiState()
    data class Ended(val reason: String) : CallUiState()
}

class MainViewModel : ViewModel() {

    private val api = ApiClient.apiService

    private val _authUiState = MutableStateFlow<AuthUiState>(AuthUiState.Idle)
    val authUiState: StateFlow<AuthUiState> = _authUiState.asStateFlow()

    private val _walletBalance = MutableStateFlow(0)
    val walletBalance: StateFlow<Int> = _walletBalance.asStateFlow()

    private val _listeners = MutableStateFlow<List<ListenerDto>>(emptyList())
    val listeners: StateFlow<List<ListenerDto>> = _listeners.asStateFlow()

    private val _callUiState = MutableStateFlow<CallUiState>(CallUiState.Idle)
    val callUiState: StateFlow<CallUiState> = _callUiState.asStateFlow()

    private val _uiMessage = MutableStateFlow<String?>(null)
    val uiMessage: StateFlow<String?> = _uiMessage.asStateFlow()

    private var heartbeatJob: Job? = null
    private var isStartingCall = false

    fun requestOtp(phone: String) {
        if (phone.isBlank()) {
            _authUiState.value = AuthUiState.Error("Please enter a valid phone number")
            return
        }

        viewModelScope.launch {
            _authUiState.value = AuthUiState.Loading
            try {
                val response = api.requestOtp(AuthRequest(phone.trim()))
                val body = response.body()
                if (response.isSuccessful && body != null) {
                    _authUiState.value = AuthUiState.OtpSent(
                        phone = phone.trim(),
                        devOtp = body.otp ?: "123456"
                    )
                } else {
                    _authUiState.value = AuthUiState.Error("Failed to request OTP")
                }
            } catch (e: Exception) {
                _authUiState.value = AuthUiState.Error(e.message ?: "Network error. Is backend server running?")
            }
        }
    }

    fun verifyOtp(phone: String, code: String) {
        if (code.isBlank()) {
            _authUiState.value = AuthUiState.Error("Please enter OTP code")
            return
        }

        viewModelScope.launch {
            _authUiState.value = AuthUiState.Loading
            try {
                val response = api.verifyOtp(VerifyRequest(phone.trim(), code.trim()))
                val body = response.body()
                if (response.isSuccessful && body != null) {
                    ApiClient.authToken = body.token
                    _walletBalance.value = body.user.balance
                    _authUiState.value = AuthUiState.LoggedIn(body.user)

                    fetchWallet()
                    fetchListeners()
                } else {
                    _authUiState.value = AuthUiState.Error("Invalid OTP code")
                }
            } catch (e: Exception) {
                _authUiState.value = AuthUiState.Error(e.message ?: "Verification failed")
            }
        }
    }

    fun fetchWallet() {
        viewModelScope.launch {
            try {
                val res = api.getWallet()
                val body = res.body()
                if (res.isSuccessful && body != null) {
                    _walletBalance.value = body.balance
                }
            } catch (_: Exception) { }
        }
    }

    fun topupWallet(amount: Int) {
        if (amount <= 0) return
        viewModelScope.launch {
            try {
                val res = api.topupWallet(TopupRequest(amount))
                val body = res.body()
                if (res.isSuccessful && body != null) {
                    _walletBalance.value = body.balance
                    _uiMessage.value = "Wallet credited with ₹$amount successfully!"
                } else {
                    _uiMessage.value = "Top-up failed"
                }
            } catch (e: Exception) {
                _uiMessage.value = "Top-up error: ${e.message}"
            }
        }
    }

    fun fetchListeners() {
        viewModelScope.launch {
            try {
                val res = api.getListeners()
                val body = res.body()
                if (res.isSuccessful && body != null) {
                    _listeners.value = body
                }
            } catch (_: Exception) { }
        }
    }

    fun startCall(listenerId: String) {
        if (isStartingCall || _callUiState.value !is CallUiState.Idle) {
            return
        }

        if (_walletBalance.value < 1) {
            _uiMessage.value = "Insufficient wallet balance to place a call. Minimum ₹1 required."
            return
        }

        isStartingCall = true
        _callUiState.value = CallUiState.Starting

        viewModelScope.launch {
            try {
                val res = api.startCall(StartCallRequest(listenerId))
                val body = res.body()
                if (res.isSuccessful && body != null) {
                    _walletBalance.value = body.balance

                    _callUiState.value = CallUiState.InCall(
                        callId = body.id,
                        listenerName = body.listenerName ?: "Asha",
                        elapsedSeconds = 0,
                        currentMinute = body.currentMinute ?: 1,
                        billedMinutes = body.billedMinutes ?: 1,
                        balance = body.balance
                    )

                    startHeartbeatLoop(body.id)
                } else {
                    val errBody = res.errorBody()?.string()
                    _uiMessage.value = if (errBody?.contains("balance") == true)
                        "Insufficient wallet balance to start call"
                    else
                        "Failed to start call"

                    _callUiState.value = CallUiState.Idle
                }
            } catch (e: Exception) {
                _uiMessage.value = "Error starting call: ${e.message}"
                _callUiState.value = CallUiState.Idle
            } finally {
                isStartingCall = false
            }
        }
    }

    private fun startHeartbeatLoop(callId: String) {
        heartbeatJob?.cancel()
        heartbeatJob = viewModelScope.launch {
            var seconds = 0
            while (isActive) {
                delay(1000)
                seconds++

                val currentCallState = _callUiState.value
                if (currentCallState is CallUiState.InCall) {
                    _callUiState.value = currentCallState.copy(elapsedSeconds = seconds)

                    if (seconds % 15 == 0) {
                        sendHeartbeat(callId)
                    }
                } else {
                    break
                }
            }
        }
    }

    private suspend fun sendHeartbeat(callId: String) {
        try {
            val res = api.sendHeartbeat(callId)
            val body = res.body()
            if (res.isSuccessful && body != null) {
                _walletBalance.value = body.balance

                if (body.status == "ENDED_ZERO_BALANCE") {
                    heartbeatJob?.cancel()
                    _callUiState.value = CallUiState.Ended("Call ended: Wallet balance reached ₹0")
                    fetchWallet()
                } else if (body.status == "CONNECTED") {
                    val currentCall = _callUiState.value
                    if (currentCall is CallUiState.InCall) {
                        _callUiState.value = currentCall.copy(
                            currentMinute = body.currentMinute ?: currentCall.currentMinute,
                            billedMinutes = body.billedMinutes ?: currentCall.billedMinutes,
                            balance = body.balance
                        )
                    }
                } else {
                    heartbeatJob?.cancel()
                    _callUiState.value = CallUiState.Ended("Call ended by server")
                    fetchWallet()
                }
            }
        } catch (_: Exception) { }
    }

    fun endCall() {
        val currentCall = _callUiState.value
        if (currentCall is CallUiState.InCall) {
            val callId = currentCall.callId
            heartbeatJob?.cancel()
            _callUiState.value = CallUiState.Ended("Call ended by user")

            viewModelScope.launch {
                try {
                    val res = api.endCall(callId)
                    val body = res.body()
                    if (res.isSuccessful && body != null) {
                        _walletBalance.value = body.balance
                    }
                } catch (_: Exception) { }
                fetchWallet()
            }
        }
    }

    fun dismissEndedCallDialog() {
        _callUiState.value = CallUiState.Idle
    }

    fun clearUiMessage() {
        _uiMessage.value = null
    }
}
