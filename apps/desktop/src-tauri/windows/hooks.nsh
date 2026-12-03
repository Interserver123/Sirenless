; Sirenless NSIS hooks.
; The Guardian service runs its own copy of guardian-svc.exe from Program Files\Sirenless\Guardian.
; An app update only replaces the copy next to the app, so after install we refresh the service's copy
; (the installer is already elevated) and restart the service. Device config in ProgramData is untouched.

!macro NSIS_HOOK_POSTINSTALL
  nsExec::ExecToLog 'sc.exe query SirenlessGuardian'
  Pop $0
  ${If} $0 == 0
    DetailPrint "Updating Sirenless Guardian service..."
    nsExec::ExecToLog 'sc.exe stop SirenlessGuardian'
    Pop $0
    CreateDirectory "$PROGRAMFILES64\Sirenless\Guardian"
    StrCpy $1 0
    ${Do}
      Sleep 1000
      ClearErrors
      CopyFiles /SILENT "$INSTDIR\guardian-svc.exe" "$PROGRAMFILES64\Sirenless\Guardian\guardian-svc.exe"
      ${IfNot} ${Errors}
        ${Break}
      ${EndIf}
      IntOp $1 $1 + 1
    ${LoopUntil} $1 >= 15
    nsExec::ExecToLog 'sc.exe start SirenlessGuardian'
    Pop $0
  ${EndIf}
!macroend
