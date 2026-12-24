package com.smartspend.app.ui

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.smartspend.app.R
import com.smartspend.app.ui.navigation.Routes

internal class BarItem(val route: String, @StringRes val label: Int, @DrawableRes val icon: Int)

internal val BAR_ITEMS = listOf(
    BarItem(Routes.HOME, R.string.nav_home, R.drawable.ic_nav_home),
    BarItem(Routes.DASHBOARD, R.string.dashboard_button, R.drawable.ic_nav_dashboard),
    BarItem(Routes.IMPORT, R.string.import_button, R.drawable.ic_nav_import),
    BarItem(Routes.HISTORY, R.string.history_button, R.drawable.ic_nav_history),
)

/** The floating bottom bar; Scaffold places it below the content, so it never covers a screen. */
@Composable
internal fun AppBottomBar(currentRoute: String?, onNavigate: (String) -> Unit) {
    val description = stringResource(R.string.bottom_bar_description)
    Surface(
        shape = RoundedCornerShape(28.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        shadowElevation = 6.dp,
        modifier = Modifier.navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .semantics { contentDescription = description },
    ) {
        NavigationBar(containerColor = Color.Transparent, windowInsets = WindowInsets(0)) {
            BAR_ITEMS.forEach { item ->
                val label = stringResource(item.label)
                NavigationBarItem(
                    selected = item.route == currentRoute,
                    onClick = { onNavigate(item.route) },
                    icon = { Icon(painterResource(item.icon), contentDescription = null) },
                    label = { Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                )
            }
        }
    }
}
