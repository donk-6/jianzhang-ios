@echo off
cd /d "%~dp0"
echo ============================================
echo  Jianzhang - build iOS app with EAS
echo ============================================
echo.
echo Step 1: Sign in with your Expo account.
echo (If you don't have one, register at https://expo.dev first.
echo  The account must be added to your Apple Developer team.)
echo.
call eas login --no-browser
if errorlevel 1 goto fail
echo.
echo Step 2: Building iOS app in the cloud. This takes a few minutes.
echo.
call eas build --platform ios --profile preview --wait
if errorlevel 1 goto fail
echo.
echo Build finished. Copy the install URL above and send it to me.
goto done
:fail
echo.
echo Failed. Copy the error message above and send it to me.
:done
echo.
pause
