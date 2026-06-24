' Launches the UOB RFP Evaluation platform with NO visible console window.
' Double-click to start it in the background, then it opens your browser.
' To stop it later, run stop-rfp.cmd.
Option Explicit
Dim sh, fso, base, nodeExe, server, cmd
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
base = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = base

nodeExe = sh.ExpandEnvironmentStrings("%ProgramFiles%") & "\nodejs\node.exe"
server = base & "\server\dist\index.js"

If Not fso.FileExists(server) Then
  MsgBox "Not built yet. Please run build-rfp.cmd once first.", vbExclamation, "UOB RFP Evaluation"
  WScript.Quit 1
End If

' set NODE_ENV and start node detached, window style 0 = hidden, don't wait.
cmd = "cmd /c set NODE_ENV=production&& """ & nodeExe & """ """ & server & """"
sh.Run cmd, 0, False

' Give the server a moment, then open the browser.
WScript.Sleep 2500
sh.Run "http://localhost:4000", 1, False
