; Validate the old installation before electron-builder runs its uninstaller.
; The inventory is embedded in setup, independent of the destination files.
!macro LuroWalk PREFIX
Function ${PREFIX}LuroWalk
  StrCpy $6 "$0$1"
  System::Call 'kernel32::GetFileAttributesW(w r6)i.r4'
  IntCmp $4 -1 blocked
  IntOp $5 $4 & 0x400
  IntCmp $5 0 +2
    Goto blocked
  ClearErrors
  FindFirst $2 $3 "$0$1\*"
  IfErrors blocked
  loop:
    StrCmp $3 "" done
    StrCmp $3 "." more
    StrCmp $3 ".." more
    StrCpy $6 "$0$1\$3"
    System::Call 'kernel32::GetFileAttributesW(w r6)i.r4'
    IntCmp $4 -1 blocked
    IntOp $5 $4 & 0x400
    IntCmp $5 0 +2
      Goto blocked
    ReadINIStr $5 "$PLUGINSDIR\luro-files.ini" "files" "$1\$3"
    IntOp $4 $4 & 0x10
    StrCmp $4 0 file
    StrCmp $5 "dir" 0 blocked
    Push $1
    Push $2
    StrCpy $1 "$1\$3"
    Call ${PREFIX}LuroWalk
    Pop $2
    Pop $1
    Goto more
  file:
    StrCmp $5 "file" more blocked
  more:
    FindNext $2 $3
    Goto loop
  done:
    FindClose $2
    Return
  blocked:
    MessageBox MB_OK|MB_ICONSTOP "Setup stopped to protect extra or inaccessible files in $0. Move personal files outside the application folder and retry." /SD IDOK
    SetErrorLevel 2
    Quit
FunctionEnd
!macroend

!ifdef BUILD_UNINSTALLER
  !insertmacro LuroWalk "un."
!else
  !insertmacro LuroWalk ""
!endif

!macro LuroStart
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  InitPluginsDir
  File /oname=$PLUGINSDIR\luro-files.ini "${BUILD_RESOURCES_DIR}\install-files.ini"
  StrCpy $1 ""
!macroend
!macro LuroEnd
  Pop $6
  Pop $5
  Pop $4
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro customInit
  !insertmacro LuroStart
  ReadRegStr $0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCmp $0 "" +3
  IfFileExists "$0\*.*" 0 +2
  Call LuroWalk
  ReadRegStr $0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
  StrCmp $0 "" +3
  IfFileExists "$0\*.*" 0 +2
  Call LuroWalk
  !insertmacro LuroEnd
!macroend

!macro customUnInit
  !insertmacro LuroStart
  StrCpy $0 "$INSTDIR"
  Call un.LuroWalk
  !insertmacro LuroEnd
!macroend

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
      !insertmacro LuroStart
      StrCpy $0 "$INSTDIR"
      IfFileExists "$0\*.*" 0 +2
      Call LuroWalk
      !insertmacro LuroEnd
      Abort
  FunctionEnd
!macroend
