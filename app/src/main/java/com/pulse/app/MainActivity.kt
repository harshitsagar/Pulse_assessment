package com.pulse.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.pulse.app.ui.HomeScreen
import com.pulse.app.ui.InCallScreen
import com.pulse.app.ui.LoginScreen
import com.pulse.app.ui.theme.PulseTheme
import com.pulse.app.viewmodel.AuthUiState
import com.pulse.app.viewmodel.CallUiState
import com.pulse.app.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {

    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            PulseTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    PulseApp(viewModel)
                }
            }
        }
    }
}

@Composable
fun PulseApp(viewModel: MainViewModel) {
    val authState by viewModel.authUiState.collectAsState()
    val callState by viewModel.callUiState.collectAsState()

    when (val state = authState) {
        is AuthUiState.LoggedIn -> {
            val user = state.user

            when (val currentCall = callState) {
                is CallUiState.InCall -> {
                    InCallScreen(callState = currentCall, viewModel = viewModel)
                }

                is CallUiState.Ended -> {
                    HomeScreen(user = user, viewModel = viewModel)
                    AlertDialog(
                        onDismissRequest = { viewModel.dismissEndedCallDialog() },
                        title = {
                            Text("Call Finished", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                        },
                        text = {
                            Text(currentCall.reason, fontSize = 14.sp)
                        },
                        confirmButton = {
                            TextButton(onClick = { viewModel.dismissEndedCallDialog() }) {
                                Text("OK", fontWeight = FontWeight.Bold)
                            }
                        }
                    )
                }

                else -> {
                    HomeScreen(user = user, viewModel = viewModel)
                }
            }
        }

        else -> {
            LoginScreen(viewModel = viewModel)
        }
    }
}
