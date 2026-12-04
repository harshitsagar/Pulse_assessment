package com.pulse.app.data

import com.google.gson.annotations.SerializedName

data class AuthRequest(
    @SerializedName("phone") val phone: String
)

data class AuthResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("message") val message: String?,
    @SerializedName("otp") val otp: String?
)

data class VerifyRequest(
    @SerializedName("phone") val phone: String,
    @SerializedName("code") val code: String
)

data class UserDto(
    @SerializedName("id") val id: String,
    @SerializedName("phone") val phone: String,
    @SerializedName("name") val name: String,
    @SerializedName("balance") val balance: Int,
    @SerializedName("role") val role: String
)

data class VerifyResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("token") val token: String,
    @SerializedName("user") val user: UserDto
)

data class WalletResponse(
    @SerializedName("balance") val balance: Int,
    @SerializedName("currency") val currency: String
)

data class TopupRequest(
    @SerializedName("amount") val amount: Int
)

data class TopupResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("balance") val balance: Int,
    @SerializedName("amount_added") val amountAdded: Int
)

data class ListenerDto(
    @SerializedName("id") val id: String,
    @SerializedName("name") val name: String,
    @SerializedName("phone") val phone: String,
    @SerializedName("rate_per_minute") val ratePerMinute: Int,
    @SerializedName("status") val status: String
)

data class StartCallRequest(
    @SerializedName("listener_id") val listenerId: String
)

data class CallResponse(
    @SerializedName("id") val id: String,
    @SerializedName("caller_id") val callerId: String?,
    @SerializedName("listener_id") val listenerId: String?,
    @SerializedName("listener_name") val listenerName: String?,
    @SerializedName("status") val status: String,
    @SerializedName("started_at") val startedAt: String?,
    @SerializedName("current_minute") val currentMinute: Int?,
    @SerializedName("billed_minutes") val billedMinutes: Int?,
    @SerializedName("elapsed_seconds") val elapsedSeconds: Int?,
    @SerializedName("balance") val balance: Int,
    @SerializedName("message") val message: String?
)
