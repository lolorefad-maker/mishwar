"""Prints the result of each Android screen test, with the reason for failures."""
import glob
import xml.etree.ElementTree as E
for f in glob.glob('app/build/test-results/testDebugUnitTest/*.xml'):
    for t in E.parse(f).getroot().iter('testcase'):
        x = t.find('failure'); print('PASS' if x is None else 'FAIL', t.get('name'), t.get('time') + 's')
        if x is not None:
            lines = x.text.split('\n'); print('   ', lines[0][:300])
            for l in [l for l in lines if 'jo.mishwar' in l or l.startswith('Caused')][:8]: print('   ', l[:180])
