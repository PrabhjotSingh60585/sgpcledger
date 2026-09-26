package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DirectionsBus
import androidx.compose.material.icons.filled.MarkEmailRead
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.DispatchLetter
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FleetDispatchScreen(viewModel: MainViewModel) {
    val dispatchLetters by viewModel.repository.dispatchLetters.collectAsState()
    val vehicles by viewModel.repository.vehicles.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showNewLetterDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 0) {
                ExtendedFloatingActionButton(
                    onClick = { showNewLetterDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "Compose Letter") },
                    text = { Text("Compose Letter") },
                    containerColor = MaterialTheme.colorScheme.primary
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "Dispatch Letters & Vehicle Fleet",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Dispatch Letters (${dispatchLetters.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Fleet Vehicles (${vehicles.size})", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(dispatchLetters) { letter ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Icon(imageVector = Icons.Default.MarkEmailRead, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                            Text(text = letter.dispatchNo, fontWeight = FontWeight.Bold)
                                        }
                                        SuggestionChip(
                                            onClick = {},
                                            label = { Text(letter.language, color = if (letter.language == "Punjabi") Color(0xFF059669) else Color(0xFF2563EB)) }
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(text = "To: ${letter.recipient}", fontWeight = FontWeight.SemiBold)
                                    Text(text = "Subject: ${letter.subject}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(text = letter.content, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                    Text(text = "Date: ${letter.date}", style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(vehicles) { van ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                                ) {
                                    Icon(imageVector = Icons.Default.DirectionsBus, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(text = van.vanNumber, fontWeight = FontWeight.Bold)
                                        Text(text = van.routeNo, style = MaterialTheme.typography.bodySmall)
                                        Text(text = "Driver: ${van.driverName}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        SuggestionChip(onClick = {}, label = { Text(van.status) })
                                        Text(text = "₹${"%,.0f".format(van.monthlyCost)}/mo", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // New Dispatch Letter Dialog
    if (showNewLetterDialog) {
        var recipientText by remember { mutableStateOf("") }
        var subjectText by remember { mutableStateOf("") }
        var contentText by remember { mutableStateOf("") }
        var language by remember { mutableStateOf("English") }

        AlertDialog(
            onDismissRequest = { showNewLetterDialog = false },
            title = { Text("Compose Dispatch Letter") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = language == "English",
                            onClick = { language = "English" },
                            label = { Text("English") }
                        )
                        FilterChip(
                            selected = language == "Punjabi",
                            onClick = { language = "Punjabi" },
                            label = { Text("ਪੰਜਾਬੀ (Punjabi)") }
                        )
                    }

                    OutlinedTextField(
                        value = recipientText,
                        onValueChange = { recipientText = it },
                        label = { Text("Recipient / To") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = subjectText,
                        onValueChange = { subjectText = it },
                        label = { Text("Subject") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = contentText,
                        onValueChange = { contentText = it },
                        label = { Text("Letter Body Content") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 3
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.addDispatchLetter(
                            DispatchLetter(
                                dispatchNo = "SGPC/DSP/2026/${(100..999).random()}",
                                date = todayStr,
                                recipient = recipientText.ifEmpty { "General Recipient Office" },
                                subject = subjectText.ifEmpty { "Official Sanction Notice" },
                                content = contentText.ifEmpty { "This is an official communication dispatch letter from the SGPC Administrative Office." },
                                language = language
                            )
                        )
                        showNewLetterDialog = false
                    }
                ) {
                    Text("Issue & Dispatch")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNewLetterDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
