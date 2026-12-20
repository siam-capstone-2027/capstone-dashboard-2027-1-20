import sys,unittest,zlib
sys.path.insert(0,'backend')
from prescription import extract_pdf_text,parse_prescription,compare_live
def pdf(lines):
    content='\n'.join('BT /F1 12 Tf 50 %d Td (%s) Tj ET'%(750-i*20,x.replace('(','').replace(')','')) for i,x in enumerate(lines)).encode()
    comp=zlib.compress(content);objs=[b'<< /Type /Catalog /Pages 2 0 R >>',b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',b'<< /Length '+str(len(comp)).encode()+b' /Filter /FlateDecode >>\nstream\n'+comp+b'\nendstream',b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
    out=b'%PDF-1.4\n';off=[]
    for i,o in enumerate(objs,1):off.append(len(out));out+=str(i).encode()+b' 0 obj\n'+o+b'\nendobj\n'
    xref=len(out);out+=b'xref\n0 6\n0000000000 65535 f \n'+b''.join(('%010d 00000 n \n'%x).encode() for x in off)+b'trailer << /Size 6 /Root 1 0 R >>\nstartxref\n'+str(xref).encode()+b'\n%%EOF';return out
class T(unittest.TestCase):
 def test_formats(self):
  cases=[
   ['Patient: Farida Begum','Doctor: Dr. Sharmin Akter','Diagnosis: Hypertension','Amlodipine 5 mg 1 tablet once daily after breakfast for 30 days'],
   ['Name - Monir Hossain','Physician - Dr. Mahmudul Hasan','Condition - Type 2 diabetes','Metformin 500 mg 1 tablet twice daily after meal for 30 days','Atorvastatin 10 mg 1 tablet at night for 30 days'],
   ['Patient: Rokeya Sultana','Doctor: Dr. Farhana Chowdhury','Diagnosis: Hypertension','Losartan 50 mg 1+0+1 after meal x 30 days']]
  for lines in cases:
   p=parse_prescription(extract_pdf_text(pdf(lines)),{'name':lines[0].split(':')[-1].split('-')[-1].strip(),'allergies':[],'conditions':[]})
   self.assertTrue(p['medications']);self.assertEqual(p['status'],'pending_verification');self.assertGreater(p['confidence'],.5)
 def test_allergy_and_live(self):
  p=parse_prescription('Patient: Test\nDoctor: Dr Test\nDiagnosis: Asthma\nBisoprolol 5 mg once daily',{'name':'Test','allergies':[],'conditions':['Asthma']});self.assertTrue(p['warnings'])
  self.assertEqual(compare_live(p,{'hr':140,'spo2':88,'temp':39.6})['level'],'critical')
if __name__=='__main__':unittest.main()
