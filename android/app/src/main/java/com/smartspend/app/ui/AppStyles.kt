package com.smartspend.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.smartspend.app.ui.imports.described
import com.smartspend.app.ui.theme.AppTheme

/** The one card style; the main variant is the large highlighted card. Colors come from MaterialTheme and AppTheme.colors (card fill and main-card brush). */
@Composable
internal fun AppCard(
    modifier: Modifier = Modifier,
    main: Boolean = false,
    content: @Composable ColumnScope.() -> Unit,
) {
    val colors = AppTheme.colors
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.extraLarge,
        colors = CardDefaults.cardColors(
            containerColor = if (main) Color.Transparent else colors.card,
            contentColor = if (main) colors.onMainCard else colors.onCard,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (main) Modifier.background(colors.mainCard) else Modifier)
                .padding(if (main) 24.dp else 16.dp),
        ) { content() }
    }
}

@Composable
internal fun PrimaryButton(label: String, onClick: () -> Unit, enabled: Boolean = true) {
    Button(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().described(label)) { Text(label) }
}

@Composable
internal fun TonalButton(label: String, onClick: () -> Unit, enabled: Boolean = true) {
    FilledTonalButton(onClick = onClick, enabled = enabled, modifier = Modifier.fillMaxWidth().described(label)) {
        Text(label)
    }
}
