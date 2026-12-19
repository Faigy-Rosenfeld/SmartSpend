package com.smartspend.app

/** Work run once when the app process starts. Tasks are contributed through Hilt multibinding. */
fun interface AppStartupTask {
    fun run()
}
