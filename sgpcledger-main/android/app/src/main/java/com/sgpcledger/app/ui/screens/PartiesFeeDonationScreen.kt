package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Hotel
import androidx.compose.material.icons.filled.Savings
import androidx.compose.material.icons.filled.VolunteerActivism
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.viewmodel.MainViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartiesFeeDonationScreen(viewModel: MainViewModel) {
    val parties by viewModel.repository.parties.collectAsState()
    val saraiRooms by viewModel.repository.saraiRooms.collectAsState()
    val guestBookings by viewModel.repository.guestBookings.collectAsState()
    val golakCounts by viewModel.repository.golakCounts.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "Parties, Sarai Niwas, Golak & Fees",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )

        ScrollableTabRow(selectedTabIndex = selectedTab) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                Text("Parties (${parties.size})", modifier = Modifier.padding(12.dp))
            }
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                Text("Sarai Niwas (${saraiRooms.size})", modifier = Modifier.padding(12.dp))
            }
            Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }) {
                Text("Golak Treasury", modifier = Modifier.padding(12.dp))
            }
            Tab(selected = selectedTab == 3, onClick = { selectedTab = 3 }) {
                Text("Student Fees", modifier = Modifier.padding(12.dp))
            }
        }

        when (selectedTab) {
            0 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(parties) { party ->
                        val remaining = party.preapprovedAmount - party.utilizedAmount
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
                                        Icon(imageVector = Icons.Default.Group, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                        Text(text = party.name, fontWeight = FontWeight.Bold)
                                    }
                                    SuggestionChip(onClick = {}, label = { Text(party.type) })
                                }
                                if (party.email.isNotEmpty()) {
                                    Text(text = "Email: ${party.email} | Phone: ${party.phoneNumber}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Limit: ₹${"%,.0f".format(party.preapprovedAmount)}", style = MaterialTheme.typography.bodySmall)
                                    Text("Utilized: ₹${"%,.0f".format(party.utilizedAmount)}", style = MaterialTheme.typography.bodySmall)
                                    Text("Remaining: ₹${"%,.0f".format(remaining)}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                        }
                    }
                }
            }
            1 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(saraiRooms) { room ->
                        ElevatedCard(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(16.dp)
                            ) {
                                Icon(imageVector = Icons.Default.Hotel, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(text = "Room ${room.roomNumber} - ${room.saraiName}", fontWeight = FontWeight.Bold)
                                    Text(text = "Type: ${room.roomType}", style = MaterialTheme.typography.bodySmall)
                                }
                                SuggestionChip(
                                    onClick = {},
                                    label = { Text(room.status, color = if (room.status == "Available") Color(0xFF059669) else Color(0xFFD97706)) }
                                )
                            }
                        }
                    }
                }
            }
            2 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(golakCounts) { golak ->
                        ElevatedCard(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Icon(imageVector = Icons.Default.Savings, contentDescription = null, tint = Color(0xFFD4AF37))
                                    Text(text = golak.location, fontWeight = FontWeight.Bold)
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(text = "Notes: ${golak.notes}", style = MaterialTheme.typography.bodySmall)
                                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Counted Date: ${golak.date}", style = MaterialTheme.typography.labelSmall)
                                    Text("₹${"%,.2f".format(golak.totalAmount)}", fontWeight = FontWeight.Bold, color = Color(0xFF059669))
                                }
                            }
                        }
                    }
                }
            }
            3 -> {
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Text(text = "SGPC Educational Institution Fee Register", fontWeight = FontWeight.Bold)
                        Text(text = "Collection Status: 100% Verified", style = MaterialTheme.typography.bodySmall, color = Color(0xFF059669))
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(text = "Total Collected Fees: ₹1,250,000.00", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
