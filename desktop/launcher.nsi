Unicode true
RequestExecutionLevel user
SilentInstall silent
Name "RPCC SYS Desktop"
OutFile "${OUTPUT_EXE}"
Icon "${APP_ROOT}\rpcc.ico"

Function LaunchVersion
  ; The version file may only contain an app directory name with safe characters.
  ClearErrors
  FileOpen $1 "$EXEDIR\$0" r
  IfErrors failed
  FileRead $1 $2
  FileClose $1
  StrLen $3 $2
  IntCmp $3 40 0 0 failed
  StrCpy $4 $2 4
  StrCmpS $4 "app-" 0 failed
  StrCpy $5 4
  scan:
    StrCpy $4 $2 1 $5
    StrCmp $4 "" run
    StrCpy $6 "0123456789abcdefghijklmnopqrstuvwxyz.-"
    StrCpy $7 0
    char:
      StrCpy $8 $6 1 $7
      StrCmp $8 "" failed
      StrCmpS $4 $8 matched
      IntOp $7 $7 + 1
      Goto char
    matched:
      IntOp $5 $5 + 1
      Goto scan
  run:
    IfFileExists "$EXEDIR\$2\runtime\RPCC-SYS.exe" 0 failed
    ClearErrors
    SetOutPath "$EXEDIR\$2\runtime"
    Exec '"$EXEDIR\$2\runtime\RPCC-SYS.exe"'
    IfErrors failed
    SetErrorLevel 0
    Return
  failed:
    SetErrorLevel 1
FunctionEnd

Section
  StrCpy $0 "active.txt"
  Call LaunchVersion
  GetErrorLevel $9
  StrCmp $9 0 done
  StrCpy $0 "previous.txt"
  Call LaunchVersion
  GetErrorLevel $9
  StrCmp $9 0 done
  MessageBox MB_ICONSTOP "Não foi possível abrir o RPCC SYS Desktop. Execute o instalador novamente." /SD IDOK
  done:
SectionEnd
