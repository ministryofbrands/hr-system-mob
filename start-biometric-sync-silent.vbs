Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "c:\MOB PROJECTS\HR MANAGEMENT SYSTEM\mob-hr-system"
WshShell.Run "cmd /c npm run sync:watch", 0, False
