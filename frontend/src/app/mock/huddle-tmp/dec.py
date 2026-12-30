import json,base64,glob,sys,os
f=sorted(glob.glob('/Users/mukeshreddy/.cursor/browser-logs/cdp-response-Page.captureScreenshot-*'))[-1]
open(os.path.join(os.path.dirname(__file__),sys.argv[1]+'.png'),'wb').write(base64.b64decode(json.load(open(f))['data']))
