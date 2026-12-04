package com.pulse.app.data

import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Path

interface PulseApiService {

    @POST("auth/otp/request")
    suspend fun requestOtp(@Body req: AuthRequest): Response<AuthResponse>

    @POST("auth/otp/verify")
    suspend fun verifyOtp(@Body req: VerifyRequest): Response<VerifyResponse>

    @GET("wallet")
    suspend fun getWallet(): Response<WalletResponse>

    @POST("wallet/topups")
    suspend fun topupWallet(@Body req: TopupRequest): Response<TopupResponse>

    @GET("listeners")
    suspend fun getListeners(): Response<List<ListenerDto>>

    @POST("calls")
    suspend fun startCall(@Body req: StartCallRequest): Response<CallResponse>

    @POST("calls/{id}/heartbeat")
    suspend fun sendHeartbeat(@Path("id") callId: String): Response<CallResponse>

    @POST("calls/{id}/end")
    suspend fun endCall(@Path("id") callId: String): Response<CallResponse>
}
