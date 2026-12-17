!macro customPageAfterChangeDir
  Page custom CheckLuroDestination
  Function CheckLuroDestination
    Call instFilesPre
    IfFileExists "$INSTDIR\Resinite Luro.exe" 0 checkContents
    IfFileExists "$INSTDIR\Uninstall Resinite Luro.exe" safe checkContents
    checkContents:
    FindFirst $0 $1 "$INSTDIR\*"
    loop:
      StrCmp $1 "" done
      StrCmp $1 "." more
      StrCmp $1 ".." more
      FindClose $0
      MessageBox MB_OK|MB_ICONSTOP "The selected folder contains other files. Restart setup and choose an empty folder. Uninstalling removes the application folder."
      Quit
    more:
      FindNext $0 $1
      Goto loop
    done:
      FindClose $0
    safe:
      Abort
  FunctionEnd
!macroend
