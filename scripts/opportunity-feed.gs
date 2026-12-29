// In a spreadsheet-bound Apps Script project, add opportunities/tracker.js as a second .gs file.
function doGet(){
 const sheet=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty("TRACKER_ID")).getSheetByName('Open Opportunities');
 const rows=sheet.getRange(1,1,sheet.getLastRow(),21).getDisplayValues();
 const day=Utilities.formatDate(new Date(),'Africa/Lagos','yyyy-MM-dd');
 return ContentService.createTextOutput(JSON.stringify({day,items:publicListings(rows,day)})).setMimeType(ContentService.MimeType.JSON);
}
