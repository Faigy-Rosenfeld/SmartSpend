package com.smartspend.app.transactions

import java.time.YearMonth

/** A null field is not filtered; the set ones are combined with AND (AC-08.18). */
data class TransactionsFilter(val month: YearMonth? = null, val categoryId: String? = null)
