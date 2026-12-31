package com.smartspend.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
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
        shape = CARD_SHAPE,
        border = if (main) null else BorderStroke(CARD_BORDER, MaterialTheme.colorScheme.outlineVariant),
        colors = CardDefaults.cardColors(
            containerColor = if (main) Color.Transparent else colors.card,
            contentColor = if (main) colors.onMainCard else colors.onCard,
        ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (main) Modifier.background(colors.mainCard) else Modifier)
                .padding(if (main) 20.dp else 16.dp),
        ) { content() }
    }
}

@Composable
internal fun PrimaryButton(label: String, onClick: () -> Unit, enabled: Boolean = true) {
    Button(onClick = onClick, enabled = enabled, modifier = buttonModifier(label)) { Text(label) }
}

@Composable
internal fun SecondaryButton(label: String, onClick: () -> Unit, enabled: Boolean = true, danger: Boolean = false) {
    val colors = if (danger) {
        ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
    } else {
        ButtonDefaults.outlinedButtonColors()
    }
    OutlinedButton(onClick = onClick, enabled = enabled, colors = colors, modifier = buttonModifier(label)) {
        Text(label)
    }
}

private fun buttonModifier(label: String) = Modifier.fillMaxWidth().heightIn(min = BUTTON_HEIGHT).described(label)

internal val CARD_SHAPE = RoundedCornerShape(14.dp)
private val CARD_BORDER = 1.dp
private val BUTTON_HEIGHT = 48.dp
