@echo off
setlocal
set "sandbox=%LOCALAPPDATA%\Helixine\preview"
call code --user-data-dir "%sandbox%\data" --extensions-dir "%sandbox%\extensions" --new-window "%~dp0README.md"
