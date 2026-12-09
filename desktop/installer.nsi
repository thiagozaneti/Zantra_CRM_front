Unicode true
RequestExecutionLevel user
!ifdef LOCAL_TEST
SetCompress off
!else
SetCompressor zlib
!endif
SetDatablockOptimize on
Name "RPCC SYS Desktop"
OutFile "${OUTPUT_EXE}"
InstallDir "$LOCALAPPDATA\RPCC SYS Desktop"
ShowInstDetails nevershow
VIProductVersion "${APP_VERSION}.0"
VIAddVersionKey /LANG=1046 "ProductName" "RPCC SYS Desktop"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do RPCC SYS Desktop"
VIAddVersionKey /LANG=1046 "CompanyName" "Zantra"
VIAddVersionKey /LANG=1046 "FileVersion" "${APP_VERSION}"

!include "MUI2.nsh"
!include "WinVer.nsh"
!include "LogicLib.nsh"
Icon "${APP_ROOT}\rpcc.ico"
UninstallIcon "${APP_ROOT}\rpcc.ico"

Var Payload
Var Processor

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

Function .onInit
  StrCpy $INSTDIR "$LOCALAPPDATA\RPCC SYS Desktop"
  System::Alloc 64
  Pop $0
  System::Call 'kernel32::GetNativeSystemInfo(p r0)'
  System::Call '*$0(&i2 .r1)'
  System::Free $0
  StrCpy $Processor $1

  ${If} ${IsWin7}
    ${IfNot} ${AtLeastServicePack} 1
      MessageBox MB_ICONSTOP "O RPCC SYS Desktop requer Windows 7 com Service Pack 1."
      Abort
    ${EndIf}
    ${If} $Processor == 0
      StrCpy $Payload "win7-x86"
    ${ElseIf} $Processor == 9
      StrCpy $Payload "win7-x64"
    ${EndIf}
  ${ElseIf} ${AtLeastWin10}
    ${If} $Processor == 9
      StrCpy $Payload "modern-x64"
    ${ElseIf} $Processor == 12
      StrCpy $Payload "modern-arm64"
    ${EndIf}
  ${EndIf}
  ${If} $Payload == ""
    MessageBox MB_ICONSTOP "Este Windows não é compatível. Use Windows 7 SP1 (32 ou 64 bits) ou Windows 10/11 de 64 bits."
    Abort
  ${EndIf}
FunctionEnd

!macro InstallPayload TARGET
  SetOutPath "$INSTDIR\app-${APP_VERSION}-${TARGET}\runtime"
  File /r "${PAYLOAD_ROOT}\${TARGET}\runtime\*.*"
  SetOutPath "$INSTDIR\app-${APP_VERSION}-${TARGET}\runtime\resources\app"
  File /r "${APP_ROOT}\*.*"
!macroend

Section "RPCC SYS Desktop"
  ClearErrors
  ${If} $Payload == "win7-x86"
    !insertmacro InstallPayload "win7-x86"
  ${ElseIf} $Payload == "win7-x64"
    !insertmacro InstallPayload "win7-x64"
  ${ElseIf} $Payload == "modern-arm64"
    !insertmacro InstallPayload "modern-arm64"
  ${Else}
    !insertmacro InstallPayload "modern-x64"
  ${EndIf}
  IfErrors install_failed

  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\RPCC SYS Desktop.lnk" "$INSTDIR\app-${APP_VERSION}-$Payload\runtime\RPCC-SYS.exe" "" "$INSTDIR\app-${APP_VERSION}-$Payload\runtime\resources\app\rpcc.ico"
  CreateShortcut "$SMPROGRAMS\RPCC SYS Desktop.lnk" "$INSTDIR\app-${APP_VERSION}-$Payload\runtime\RPCC-SYS.exe" "" "$INSTDIR\app-${APP_VERSION}-$Payload\runtime\resources\app\rpcc.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RPCCSYSDesktop" "DisplayName" "RPCC SYS Desktop"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RPCCSYSDesktop" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RPCCSYSDesktop" "UninstallString" '$\"$INSTDIR\Uninstall.exe$\"'
  IfErrors install_failed
  Goto install_done
  install_failed:
    MessageBox MB_ICONSTOP "Não foi possível gravar o aplicativo. Feche o RPCC SYS Desktop e tente novamente."
    Abort
  install_done:
SectionEnd

Section "Uninstall"
  StrCpy $INSTDIR "$LOCALAPPDATA\RPCC SYS Desktop"
  Delete "$DESKTOP\RPCC SYS Desktop.lnk"
  Delete "$SMPROGRAMS\RPCC SYS Desktop.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\RPCCSYSDesktop"
  FindFirst $0 $1 "$INSTDIR\app-*"
  uninstall_apps:
    StrCmp $1 "" uninstall_done
    RMDir /r "$INSTDIR\$1"
    FindNext $0 $1
    Goto uninstall_apps
  uninstall_done:
  FindClose $0
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
