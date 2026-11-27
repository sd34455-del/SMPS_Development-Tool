"use strict";
/* =====================================================================
   SMPS 설계 툴 - 공식 데이터
   입력 필드: [id, 라벨, 단위, 기본값]
   calc(v) → [[라벨, 값, 단위, 경고여부], ...]
   ===================================================================== */
const PI = Math.PI, MU0 = 4 * PI * 1e-7;
const sq = x => x * x;

const GROUPS = [
{ name: "일정", tabs: [ { id: "calendar", name: "📅 캘린더", custom: true, calcs: [] } ] },
{ name: "자료", tabs: [ { id: "datasheet", name: "📎 데이터시트", custom: true, calcs: [] } ] },
{ name: "기본", tabs: [
 { id: "basic", name: "기본 전기 공식", calcs: [
  { title: "옴의 법칙 / 전력", fig: FIG.ohm, formula: ["I = V / R", "P = V·I = I²R = V²/R"],
    inputs: [["V","전압","V",12],["R","저항","Ω",10]],
    calc: v => [["전류 I", v.V/v.R, "A"], ["전력 P", sq(v.V)/v.R, "W"]] },
  { title: "RMS 전류 (삼각파 리플 / 펄스)", fig: FIG.rms, formula: ["삼각파 리플: Irms = √(Idc² + ΔI²/12)", "펄스: Irms = Ipk·√D"],
    inputs: [["Idc","평균 전류","A",3],["dI","피크-피크 리플 ΔI","A",1],["Ipk","펄스 피크","A",5],["D","듀티 D","",0.4]],
    calc: v => [["삼각파 포함 Irms", Math.sqrt(sq(v.Idc)+sq(v.dI)/12), "A"], ["펄스 Irms", v.Ipk*Math.sqrt(v.D), "A"]] },
  { title: "RC / LC 시정수·공진", fig: FIG.rclc, formula: ["τ = R·C,  fc = 1/(2πRC)", "f0 = 1/(2π√(LC)),  Z0 = √(L/C)"],
    inputs: [["R","R","kΩ",10],["C","C","µF",1],["L","L","µH",10]],
    calc: v => { const R=v.R*1e3, C=v.C*1e-6, L=v.L*1e-6; return [
      ["시정수 τ", R*C*1e3, "ms"], ["RC 차단주파수 fc", 1/(2*PI*R*C), "Hz"],
      ["LC 공진 f0", 1/(2*PI*Math.sqrt(L*C))/1e3, "kHz"], ["특성 임피던스 Z0", Math.sqrt(L/C), "Ω"]]; } },
  { title: "저장 에너지", fig: FIG.energy, formula: ["EL = ½·L·I²", "EC = ½·C·V²"],
    inputs: [["L","L","µH",47],["I","I","A",5],["C","C","µF",470],["V","V","V",400]],
    calc: v => [["인덕터 에너지", 0.5*v.L*1e-6*sq(v.I)*1e6, "µJ"], ["커패시터 에너지", 0.5*v.C*1e-6*sq(v.V)*1e3, "mJ"]] },
  { title: "dB 변환 / 효율", fig: FIG.db, formula: ["dB(전압) = 20·log10(A)", "η = Po/Pin,  Ploss = Pin − Po"],
    inputs: [["A","전압 이득(배)","",10],["Po","출력 전력","W",60],["Pin","입력 전력","W",70]],
    calc: v => [["이득", 20*Math.log10(v.A), "dB"], ["효율 η", v.Po/v.Pin*100, "%"], ["손실", v.Pin-v.Po, "W"]] },
]}
]},

{ name: "토폴로지", tabs: [
 { id: "buck", name: "Buck (강압)", calcs: [
  { title: "Buck 컨버터 (CCM)", formula: [
     "D = Vo / Vin",
     "ΔIL = r·Io",
     "L = (Vin − Vo)·D / (fsw·ΔIL)",
     "Ipk = Io + ΔIL/2",
     "Cout ≥ ΔIL / (8·fsw·ΔVo)",
     "ESR ≤ ΔVo / ΔIL"],
    inputs: [["Vin","입력 전압","V",24],["Vo","출력 전압","V",5],["Io","출력 전류","A",3],["f","스위칭 주파수","kHz",300],
             ["r","리플 비율 ΔIL/Io","%",30],["dV","출력 리플 ΔVo","mV",30],["eta","효율 η","%",90]],
    calc: v => { const D=v.Vo/v.Vin, dI=v.r/100*v.Io, f=v.f*1e3, dV=v.dV/1e3;
      return [["듀티 D", D, "", D>=1], ["인덕턴스 L", (v.Vin-v.Vo)*D/(f*dI)*1e6, "µH"], ["ΔIL", dI, "A"],
        ["인덕터 피크 전류", v.Io+dI/2, "A"], ["최소 Cout", dI/(8*f*dV)*1e6, "µF"], ["허용 ESR", dV/dI*1e3, "mΩ"],
        ["Cout 리플 전류 rms", dI/Math.sqrt(12), "A"], ["출력 전력", v.Vo*v.Io, "W"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
 ]},
 { id: "boost", name: "Boost (승압)", calcs: [
  { title: "Boost 컨버터 (CCM)", formula: [
     "D = 1 − Vin/Vo",
     "Iin = Vo·Io / (η·Vin)",
     "ΔIL = r·Iin",
     "L = Vin·D / (fsw·ΔIL)",
     "Ipk = Iin + ΔIL/2",
     "Cout ≥ Io·D / (fsw·ΔVo)"],
    inputs: [["Vin","입력 전압(최소)","V",12],["Vo","출력 전압","V",24],["Io","출력 전류","A",1],["f","스위칭 주파수","kHz",200],
             ["r","리플 비율 ΔIL/Iin","%",30],["dV","출력 리플 ΔVo","mV",100],["eta","효율 η","%",92]],
    calc: v => { const D=1-v.Vin/v.Vo, Iin=v.Vo*v.Io/(v.eta/100)/v.Vin, dI=v.r/100*Iin, f=v.f*1e3, dV=v.dV/1e3;
      return [["듀티 D", D, "", D>=0.9], ["입력 전류 Iin", Iin, "A"], ["인덕턴스 L", v.Vin*D/(f*dI)*1e6, "µH"],
        ["인덕터 피크 전류", Iin+dI/2, "A"], ["최소 Cout", v.Io*D/(f*dV)*1e6, "µF"],
        ["Cout 리플 전류 rms", v.Io*Math.sqrt(D/(1-D)), "A"], ["스위치 전압 스트레스", v.Vo, "V"]]; } },
 ]},
 { id: "buckboost", name: "Buck-Boost (승강압)", calcs: [
  { title: "단일 인덕터 Buck-Boost 승강압 (CCM, 출력 극성 반전 구조)", formula: [
     "D = |Vo| / (Vin + |Vo|)",
     "IL,avg = Io / (1 − D)",
     "ΔIL = r·IL,avg",
     "L = Vin·D / (fsw·ΔIL)",
     "Cout ≥ Io·D / (fsw·ΔVo)",
     "스위치 전압 = Vin + |Vo|"],
    inputs: [["Vin","입력 전압","V",12],["Vo","출력 전압(크기)","V",12],["Io","출력 전류","A",1],["f","스위칭 주파수","kHz",200],
             ["r","리플 비율","%",30],["dV","출력 리플","mV",100]],
    calc: v => { const D=v.Vo/(v.Vin+v.Vo), IL=v.Io/(1-D), dI=v.r/100*IL, f=v.f*1e3, dV=v.dV/1e3;
      return [["듀티 D", D, ""], ["IL 평균", IL, "A"], ["인덕턴스 L", v.Vin*D/(f*dI)*1e6, "µH"],
        ["인덕터 피크", IL+dI/2, "A"], ["최소 Cout", v.Io*D/(f*dV)*1e6, "µF"], ["스위치 전압", v.Vin+v.Vo, "V"]]; } },
  { title: "4스위치 비반전 Buck-Boost 승강압 (CCM)", formula: [
     "강압 모드 (Vin > Vo):  D = Vo/Vin,   L = (Vin,max − Vo)·D / (fsw·r·Io)",
     "승압 모드 (Vin < Vo):  D = 1 − Vin/Vo,   Iin = Vo·Io/(η·Vin),   L = Vin,min·D / (fsw·r·Iin)",
     "L = 두 모드 중 큰 값,   ΔIL = (모드별 식에 선정 L 대입)",
     "Ipk = Io + ΔIL/2 (강압) / Iin + ΔIL/2 (승압)",
     "Cout ≥ ΔIL/(8·fsw·ΔVo) (강압) / Io·D/(fsw·ΔVo) (승압)",
     "스위치 전압 = max(Vin,max, Vo)"],
    inputs: [["Vmin","최소 입력","V",9],["Vmax","최대 입력","V",36],["Vo","출력 전압","V",12],["Io","출력 전류","A",3],["f","fsw","kHz",400],
             ["r","리플 비율","%",30],["dV","출력 리플","mV",50],["eta","효율 η","%",93]],
    calc: v => { const f=v.f*1e3, dV=v.dV/1e3, bk=v.Vmax>v.Vo, bo=v.Vmin<v.Vo, eta=v.eta/100,
        Db=v.Vo/v.Vmax, Lb=(v.Vmax-v.Vo)*Db/(f*v.r/100*v.Io),
        Do=1-v.Vmin/v.Vo, Iin=v.Vo*v.Io/eta/v.Vmin, Lo=v.Vmin*Do/(f*v.r/100*Iin),
        L=Math.max(bk?Lb:0, bo?Lo:0), dIb=(v.Vmax-v.Vo)*Db/(f*L), dIo=v.Vmin*Do/(f*L),
        pk=Math.max(bk?v.Io+dIb/2:0, bo?Iin+dIo/2:0), C=Math.max(bk?dIb/(8*f*dV):0, bo?v.Io*Do/(f*dV):0);
      return [["강압 모드 D (Vin,max)", bk?Db:NaN, ""], ["강압 모드 필요 L", bk?Lb*1e6:NaN, "µH"],
        ["승압 모드 D (Vin,min)", bo?Do:NaN, "", bo&&Do>=0.9], ["승압 모드 필요 L", bo?Lo*1e6:NaN, "µH"],
        ["선정 L (큰 값)", L*1e6, "µH"], ["인덕터 피크 전류", pk, "A"], ["최소 Cout", C*1e6, "µF"],
        ["승압 모드 입력 전류", bo?Iin:NaN, "A"], ["스위치 전압", Math.max(v.Vmax,v.Vo), "V"], ["Vin이 Vo를 가로지름(3모드 필요)", bk&&bo?1:0, "1=예"]]; } },
 ]},
 { id: "flyback", name: "Flyback", calcs: [
  { title: "Flyback 1차 설계 (CCM/BCM)", formula: [
     "n = Np/Ns = Vin,min·Dmax / ((Vo+Vf)·(1−Dmax))",
     "Pin = Po/η",
     "Idc = Pin / (Vin,min·Dmax)",
     "ΔI = KRF·Idc   (KRF=2 → BCM, <2 → CCM)",
     "Ipk = Idc + ΔI/2",
     "Lp = Vin,min·Dmax / (fsw·ΔI)",
     "Vds = Vin,max + n(Vo+Vf) + Vspike",
     "Cout ≥ Io·Dmax / (fsw·ΔVo)"],
    inputs: [["Vmin","최소 DC 입력","V",90],["Vmax","최대 DC 입력","V",375],["Vo","출력 전압","V",12],["Io","출력 전류","A",2],
             ["Vf","정류 다이오드 Vf","V",0.5],["eta","효율 η","%",85],["f","스위칭 주파수","kHz",65],["Dmax","최대 듀티","",0.45],
             ["krf","KRF (0~2)","",0.8],["Vsp","누설 스파이크","V",60],["dV","출력 리플","mV",120]],
    calc: v => { const n=v.Vmin*v.Dmax/((v.Vo+v.Vf)*(1-v.Dmax)), Po=v.Vo*v.Io, Pin=Po/(v.eta/100),
        Idc=Pin/(v.Vmin*v.Dmax), dI=v.krf*Idc, Ipk=Idc+dI/2, f=v.f*1e3, a=Ipk-dI,
        Irms=Math.sqrt(v.Dmax*(a*a+a*Ipk+Ipk*Ipk)/3), sa=a*n, sb=Ipk*n,
        Isrms=Math.sqrt((1-v.Dmax)*(sa*sa+sa*sb+sb*sb)/3);
      return [["권선비 n (Np/Ns)", n, ""], ["출력 전력", Po, "W"], ["입력 전력", Pin, "W"],
        ["1차 평균 전류(ON)", Idc, "A"], ["1차 피크 전류", Ipk, "A"], ["1차 인덕턴스 Lp", v.Vmin*v.Dmax/(f*dI)*1e6, "µH"],
        ["1차 rms 전류", Irms, "A"], ["2차 피크 전류", sb, "A"], ["2차 rms 전류", Isrms, "A"],
        ["반사 전압 Vor", n*(v.Vo+v.Vf), "V"], ["MOSFET Vds 최대", v.Vmax+n*(v.Vo+v.Vf)+v.Vsp, "V"],
        ["다이오드 역전압", v.Vo+v.Vmax/n, "V"], ["최소 Cout", v.Io*v.Dmax/(f*v.dV/1e3)*1e6, "µF"]]; } },
  { title: "Flyback DCM(BCM 경계) 1차 인덕턴스", formula: ["Lp = (Vin,min·Dmax)² / (2·Pin·fsw)"],
    inputs: [["Vmin","최소 DC 입력","V",90],["Dmax","최대 듀티","",0.45],["Po","출력 전력","W",24],["eta","효율","%",85],["f","스위칭 주파수","kHz",65]],
    calc: v => { const Pin=v.Po/(v.eta/100);
      return [["Lp (최대값)", sq(v.Vmin*v.Dmax)/(2*Pin*v.f*1e3)*1e6, "µH"], ["피크 전류", 2*Pin/(v.Vmin*v.Dmax), "A"]]; } },
 ]},
 { id: "forward", name: "Forward", calcs: [
  { title: "싱글 스위치 Forward", formula: [
     "Ns/Np = (Vo+Vf) / (Vin,min·Dmax)",
     "D(Vin,max) = (Vo+Vf) / (Vin,max·Ns/Np)",
     "ΔIL = r·Io",
     "Lo = Vo·(1−D(Vin,max)) / (fsw·ΔIL)",
     "Co ≥ ΔIL / (8·fsw·ΔVo)",
     "Vds ≈ 2·Vin,max (리셋 권선 1:1)"],
    inputs: [["Vmin","최소 DC 입력","V",36],["Vmax","최대 DC 입력","V",75],["Vo","출력 전압","V",5],["Io","출력 전류","A",10],
             ["Vf","정류 Vf","V",0.5],["f","스위칭 주파수","kHz",200],["Dmax","최대 듀티","",0.45],["r","리플 비율","%",30],["dV","출력 리플","mV",50],["eta","효율","%",88]],
    calc: v => { const ns=(v.Vo+v.Vf)/(v.Vmin*v.Dmax), Dm=(v.Vo+v.Vf)/(v.Vmax*ns), dI=v.r/100*v.Io, f=v.f*1e3;
      return [["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["최소 입력 듀티", Dm, ""],
        ["출력 인덕터 Lo", v.Vo*(1-Dm)/(f*dI)*1e6, "µH"], ["Lo 피크 전류", v.Io+dI/2, "A"],
        ["최소 Co", dI/(8*f*v.dV/1e3)*1e6, "µF"], ["MOSFET Vds", 2*v.Vmax, "V"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
 ]},
 { id: "llc", name: "LLC 공진형", calcs: [
  { title: "LLC (하프브리지, FHA)", formula: [
     "fr = 1 / (2π√(Lr·Cr))",
     "Ln = Lm/Lr,   fn = fs/fr",
     "Rac = 8·n²·Ro/π²,   Ro = Vo²/Po",
     "Q = √(Lr/Cr) / Rac",
     "M = 1 / √[(1 + 1/Ln − 1/(Ln·fn²))² + Q²(fn − 1/fn)²]",
     "입력 전압 Vin 이 주어지면:  필요 이득 Mreq = 2·n·Vo / Vin",
     "  → M(fn) = Mreq 가 되는 fn 을 역산 (유도성 영역, fn 3 → 낮춤)  →  fs = fn·fr",
     "fs 를 정하면:  Vin = 2·n·Vo / M"],
    inputs: [["Vin","입력 전압 Vin","V",400],["Vo","출력 전압","V",24],["Po","출력 전력","W",150],["n","권선비 Np/Ns","",8],["Lr","Lr","µH",60],["Cr","Cr","nF",22],["Lm","Lm","µH",300],["fs","동작 주파수 fs (아래 'fs 에서' 항목용)","kHz",100]],
    calc: v => { const Lr=v.Lr*1e-6, Cr=v.Cr*1e-9, Lm=v.Lm*1e-6, fr=1/(2*PI*Math.sqrt(Lr*Cr)), Ln=Lm/Lr, fn=v.fs*1e3/fr,
        Ro=sq(v.Vo)/v.Po, Rac=8*sq(v.n)*Ro/sq(PI), Q=Math.sqrt(Lr/Cr)/Rac,
        M=1/Math.sqrt(sq(1+1/Ln-1/(Ln*fn*fn))+sq(Q)*sq(fn-1/fn)),
        Mf=x=>1/Math.sqrt(sq(1+1/Ln-1/(Ln*x*x))+sq(Q)*sq(x-1/x)), Mreq=2*v.n*v.Vo/v.Vin;
      let sol=NaN, Mmax=0;                              // Vin 에 필요한 이득을 만드는 fn 역산
      for (let x=3; x>=0.2; x-=0.002) { const m=Mf(x); Mmax=Math.max(Mmax,m);
        if (isNaN(sol) && m>=Mreq) { let lo=x, hi=x+0.002; for (let k=0;k<40;k++) { const mid=(lo+hi)/2; if (Mf(mid)>=Mreq) lo=mid; else hi=mid; } sol=(lo+hi)/2; } }
      return [["공진 주파수 fr", fr/1e3, "kHz"], ["Ln = Lm/Lr", Ln, ""], ["Q", Q, ""],
        ["필요 이득 Mreq (2nVo/Vin)", Mreq, "", Mreq>Mmax], ["Vin 에서 필요한 동작 fs", sol*fr/1e3, "kHz", isNaN(sol)], ["fn = fs/fr (Vin 대응)", sol, "", sol>=2.99],
        ["이 회로의 최대 이득 Mmax", Mmax, ""],
        ["fn (입력 fs 기준)", fn, ""], ["전압 이득 M (입력 fs)", M, ""], ["fs 에서 필요한 입력 전압", 2*v.n*v.Vo/M, "V"], ["Z0 = √(Lr/Cr)", Math.sqrt(Lr/Cr), "Ω"]]; } },
 ]},
 { id: "pfc", name: "Boost PFC (CCM/BCM/DCM)", calcs: [
  { title: "Boost PFC - CCM 설계", formula: [
     "Pin = Po/η,   Iin,rms = Pin / (Vac,min·PF)",
     "Ipk = √2·Iin,rms,   Vpk = √2·Vac,min",
     "D(피크) = 1 − Vpk/Vo",
     "ΔIL = r·Ipk",
     "L = Vpk·D / (fsw·ΔIL)",
     "Co = Po / (2π·fL·Vo·ΔVpp)   (라인 2배 리플)",
     "Isw,rms = Iin,rms·√(1 − 8√2·Vac/(3π·Vo))",
     "Id,rms = Iin,rms·√(8√2·Vac/(3π·Vo))"],
    inputs: [["Po","출력 전력","W",300],["Vac","최소 AC 입력(rms)","V",85],["Vo","버스 전압","V",400],["eta","효율 η","%",95],["PF","역률 PF","",0.99],
             ["f","스위칭 주파수","kHz",65],["r","리플 비율 ΔIL/Ipk","%",20],["dV","버스 리플 ΔVpp","V",20],["fL","라인 주파수","Hz",50]],
    calc: v => { const Pin=v.Po/(v.eta/100), Irms=Pin/(v.Vac*v.PF), Ipk=Math.SQRT2*Irms, Vpk=Math.SQRT2*v.Vac, D=1-Vpk/v.Vo, dI=v.r/100*Ipk, k=8*Math.SQRT2*v.Vac/(3*PI*v.Vo),
        Idrms=Irms*Math.sqrt(k), Id=v.Po/v.Vo;
      return [["입력 전력 Pin", Pin, "W"], ["입력 rms 전류", Irms, "A"], ["입력 피크 전류", Ipk, "A"], ["피크 시 듀티 D", D, "", D<=0],
        ["부스트 인덕턴스 L", Vpk*D/(v.f*1e3*dI)*1e6, "µH"], ["인덕터 피크 전류", Ipk+dI/2, "A"],
        ["최소 Co(리플 기준)", v.Po/(2*PI*v.fL*v.Vo*v.dV)*1e6, "µF"], ["스위치 rms 전류", Irms*Math.sqrt(Math.max(0,1-k)), "A"],
        ["다이오드 평균 전류", Id, "A"], ["다이오드 rms 전류", Idrms, "A"], ["Co 리플 rms(고주파)", Math.sqrt(Math.max(0,sq(Idrms)-sq(Id))), "A"],
        ["스위치/다이오드 전압", v.Vo, "V"]]; } },
  { title: "Boost PFC - BCM(임계) 설계", formula: [
     "Ipk,L = 2·√2·Pin / Vac   (라인 피크 시 인덕터 피크 전류)",
     "L = Vpk·(Vo − Vpk) / (fmin·Ipk,L·Vo)",
     "fmax = Vpk / (L·Ipk,L)   (라인 영점 부근)",
     "IL,rms ≈ Ipk,L / √6",
     "※ BCM 은 주파수가 라인 위상에 따라 변동"],
    inputs: [["Po","출력 전력","W",150],["Vac","최소 AC 입력(rms)","V",85],["Vo","버스 전압","V",400],["eta","효율 η","%",95],["fmin","원하는 최저 주파수","kHz",40]],
    calc: v => { const Pin=v.Po/(v.eta/100), Vpk=Math.SQRT2*v.Vac, Ip=2*Math.SQRT2*Pin/v.Vac, L=Vpk*(v.Vo-Vpk)/(v.fmin*1e3*Ip*v.Vo);
      return [["인덕터 피크 전류", Ip, "A"], ["인덕턴스 L", L*1e6, "µH", v.Vo<=Vpk], ["최대 주파수(영점 부근)", Vpk/(L*Ip)/1e3, "kHz"],
        ["입력 rms 전류", Pin/v.Vac, "A"], ["인덕터 rms 전류(근사)", Ip/Math.sqrt(6), "A"]]; } },
  { title: "Boost PFC - DCM(고정 on-time) 설계", formula: [
     "Vpk = √2·Vac,min,   Pin = Po/η,   T = 1/fsw",
     "DCM 한계: ton·Vo/(Vo − Vpk) ≤ T·(1 − 마진)",
     "  → Don,max = (1 − Vpk/Vo)·(1 − 마진)",
     "Pin = Vpk²·ton² / (2·L·T) · M,   M = ⟨ sin²θ · Vo/(Vo − Vpk·sinθ) ⟩  (수치 적분)",
     "L = Vpk²·Don²·T·M / (2·Pin),   ton = Don·T",
     "Ipk = Vpk·ton / L,   toff(피크) = ton·Vpk/(Vo − Vpk)",
     "IL,rms² = ⟨ (Ipk·sinθ)²/3 · Don·Vo/(Vo − Vpk·sinθ) ⟩"],
    inputs: [["Po","출력 전력","W",100],["Vac","최소 AC 입력(rms)","V",85],["Vo","버스 전압","V",400],["eta","효율 η","%",95],["f","스위칭 주파수","kHz",100],["m","DCM 마진","%",10]],
    calc: v => { const Vpk=Math.SQRT2*v.Vac, Pin=v.Po/(v.eta/100), T=1/(v.f*1e3), D=(1-Vpk/v.Vo)*(1-v.m/100), n=400;
      let M=0; for (let i=0;i<n;i++) { const s=Math.sin((i+0.5)*PI/n); M+=s*s*v.Vo/(v.Vo-Vpk*s); } M/=n;
      const L=sq(Vpk)*sq(D)*T*M/(2*Pin), ton=D*T, Ipk=Vpk*ton/L;
      let I2=0, S2=0; for (let i=0;i<n;i++) { const s=Math.sin((i+0.5)*PI/n), x=Vpk*s; I2+=sq(Ipk*s)/3*D*v.Vo/(v.Vo-x); S2+=sq(Ipk*s)/3*D; } I2/=n; S2/=n;
      return [["피크 입력 전압 Vpk", Vpk, "V", Vpk>=v.Vo], ["입력 전력 Pin", Pin, "W"], ["최대 on 듀티 Don,max", D, "", D<=0],
        ["보정계수 M", M, ""], ["부스트 인덕턴스 L (최대)", L*1e6, "µH"], ["on 시간 ton", ton*1e6, "µs"],
        ["인덕터 피크 전류", Ipk, "A"], ["피크 시 off 시간", ton*Vpk/(v.Vo-Vpk)*1e6, "µs"],
        ["피크 시 주기 사용률", D*v.Vo/(v.Vo-Vpk)*100, "%"], ["인덕터 rms 전류", Math.sqrt(I2), "A"],
        ["스위치 rms 전류", Math.sqrt(S2), "A"], ["입력 rms 전류(PF≈1)", Pin/v.Vac, "A"], ["다이오드 평균 전류", v.Po/v.Vo, "A"]]; } },
  { title: "버스 커패시터 홀드업 (PFC 출력)", formula: ["Pin = Po/η", "Co = 2·Pin·t / (Vo² − Vmin²)"],
    inputs: [["Po","다음 단 출력","W",300],["eta","다음 단 효율","%",92],["Vo","버스 전압","V",400],["Vmin","최저 허용 버스","V",300],["t","홀드업 시간","ms",20]],
    calc: v => [["필요 Co", 2*(v.Po/(v.eta/100))*v.t/1e3/(sq(v.Vo)-sq(v.Vmin))*1e6, "µF"]] },
 ]},
 { id: "bridge", name: "하프 / 풀브리지 / PSFB", calcs: [
  { title: "하프브리지 (센터탭 2차)", formula: [
     "Vo + Vf = Vin·(Ns/Np)·D   (D = 스위치당 듀티, ≤ 0.5)",
     "Ns/Np = (Vo+Vf) / (Vin,min·Dmax)",
     "D(Vin,max) = (Vo+Vf) / (Vin,max·Ns/Np)",
     "Lo = Vo·(1 − 2D) / (2·fsw·ΔIL)     (출력 리플 주파수 = 2fsw)",
     "Co ≥ ΔIL / (8·2fsw·ΔVo)",
     "Ipri,pk = (Io + ΔIL/2)·Ns/Np,   Vds = Vin,max,   Vd,rev = Vin,max·Ns/Np"],
    inputs: [["Vmin","최소 DC 입력","V",300],["Vmax","최대 DC 입력","V",400],["Vo","출력 전압","V",12],["Io","출력 전류","A",20],["Vf","정류 Vf","V",0.5],
             ["Dmax","스위치당 Dmax","",0.45],["f","fsw","kHz",100],["r","리플 비율","%",20],["dV","출력 리플","mV",50],["eta","효율","%",90]],
    calc: v => { const ns=(v.Vo+v.Vf)/(v.Vmin*v.Dmax), Dh=(v.Vo+v.Vf)/(v.Vmax*ns), dI=v.r/100*v.Io, f=v.f*1e3, Ip=(v.Io+dI/2)*ns;
      return [["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["D @Vin,max", Dh, ""], ["출력 인덕터 Lo", v.Vo*(1-2*Dh)/(2*f*dI)*1e6, "µH"],
        ["최소 Co", dI/(8*2*f*v.dV/1e3)*1e6, "µF"], ["1차 피크 전류", Ip, "A"], ["1차 rms 전류(근사)", Ip*Math.sqrt(2*v.Dmax), "A"],
        ["MOSFET Vds", v.Vmax, "V"], ["정류 다이오드 역전압", v.Vmax*ns, "V"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
  { title: "풀브리지 (센터탭 2차, 하드 스위칭)", formula: [
     "Vo + Vf = 2·Vin·(Ns/Np)·D   (D = 스위치쌍 듀티, ≤ 0.5)",
     "Ns/Np = (Vo+Vf) / (2·Vin,min·Dmax)",
     "Lo = Vo·(1 − 2D) / (2·fsw·ΔIL),   Co ≥ ΔIL/(8·2fsw·ΔVo)",
     "Vd,rev = 2·Vin,max·Ns/Np,   Vds = Vin,max"],
    inputs: [["Vmin","최소 DC 입력","V",300],["Vmax","최대 DC 입력","V",400],["Vo","출력 전압","V",24],["Io","출력 전류","A",25],["Vf","정류 Vf","V",0.6],
             ["Dmax","스위치쌍 Dmax","",0.45],["f","fsw","kHz",100],["r","리플 비율","%",20],["dV","출력 리플","mV",100],["eta","효율","%",92]],
    calc: v => { const ns=(v.Vo+v.Vf)/(2*v.Vmin*v.Dmax), Dh=(v.Vo+v.Vf)/(2*v.Vmax*ns), dI=v.r/100*v.Io, f=v.f*1e3, Ip=(v.Io+dI/2)*ns;
      return [["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["D @Vin,max", Dh, ""], ["출력 인덕터 Lo", v.Vo*(1-2*Dh)/(2*f*dI)*1e6, "µH"],
        ["최소 Co", dI/(8*2*f*v.dV/1e3)*1e6, "µF"], ["1차 피크 전류", Ip, "A"], ["1차 rms 전류(근사)", Ip*Math.sqrt(2*v.Dmax), "A"],
        ["MOSFET Vds", v.Vmax, "V"], ["정류 다이오드 역전압", 2*v.Vmax*ns, "V"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
  { title: "위상천이 풀브리지 (PSFB, ZVS)", formula: [
     "Vo + Vf = Vin·(Ns/Np)·Deff   (Deff: 2차 유효 듀티)",
     "ΔD(듀티 손실) = 4·Llk·fsw·Ip / Vin,min",
     "Ns/Np = (Vo+Vf) / (Vin,min·(Deff,max − ΔD))",
     "Lo = Vo·(1 − Deff) / (2·fsw·ΔIL)",
     "ZVS: ½·Llk·Ip,min² ≥ ½·Ceq·Vin,max²   →   Llk ≥ Ceq·Vin² / Ip,min²",
     "tdead ≈ (π/2)·√(Llk·Ceq)    (Ceq = 2·Coss + Ctr)"],
    inputs: [["Vmin","최소 DC 입력","V",340],["Vmax","최대 DC 입력","V",420],["Vo","출력 전압","V",48],["Io","출력 전류","A",20],["Vf","정류 Vf","V",0.8],
             ["Deff","Deff,max","",0.85],["f","fsw","kHz",100],["r","리플 비율","%",20],["dV","출력 리플","mV",100],["eta","효율","%",95],
             ["Llk","공진(누설) 인덕턴스 Llk","µH",5],["Ceq","Ceq = 2Coss+Ctr","pF",400],["Imin","ZVS 확보 최소 1차 전류","A",2]],
    calc: v => { const dI=v.r/100*v.Io, f=v.f*1e3, Llk=v.Llk*1e-6, Ceq=v.Ceq*1e-12,
        ns0=(v.Vo+v.Vf)/(v.Vmin*v.Deff), Ip0=(v.Io+dI/2)*ns0, dD=4*Llk*f*Ip0/v.Vmin,
        ns=(v.Vo+v.Vf)/(v.Vmin*(v.Deff-dD)), Ip=(v.Io+dI/2)*ns, Dh=(v.Vo+v.Vf)/(v.Vmax*ns), Lreq=Ceq*sq(v.Vmax)/sq(v.Imin);
      return [["듀티 손실 ΔD", dD, "", dD>0.15], ["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["Deff @Vin,max", Dh, ""],
        ["출력 인덕터 Lo", v.Vo*(1-Dh)/(2*f*dI)*1e6, "µH"], ["최소 Co", dI/(8*2*f*v.dV/1e3)*1e6, "µF"],
        ["1차 피크 전류", Ip, "A"], ["ZVS 필요 Llk", Lreq*1e6, "µH", Lreq>Llk], ["ZVS 판정(현재 Llk)", Llk>=Lreq?1:0, "1=OK", Llk<Lreq],
        ["데드타임 추정", Math.PI/2*Math.sqrt(Llk*Ceq)*1e9, "ns"], ["정류 다이오드 역전압", 2*ns*v.Vmax, "V"], ["MOSFET Vds", v.Vmax, "V"],
        ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
 ]},
 { id: "fwd2", name: "투스위치 / 액티브 클램프 Forward", calcs: [
  { title: "투스위치 Forward", formula: [
     "Ns/Np = (Vo+Vf) / (Vin,min·Dmax)    (Dmax ≤ 0.5)",
     "D(Vin,max) = (Vo+Vf) / (Vin,max·Ns/Np)",
     "Lo = Vo·(1 − D) / (fsw·ΔIL),   Co ≥ ΔIL/(8·fsw·ΔVo)",
     "Im,pk = Vin,min·Dmax / (Lm·fsw)",
     "Vds = Vin,max   (클램프 다이오드가 Vin 으로 제한)"],
    inputs: [["Vmin","최소 DC 입력","V",300],["Vmax","최대 DC 입력","V",400],["Vo","출력 전압","V",12],["Io","출력 전류","A",15],["Vf","정류 Vf","V",0.5],
             ["Dmax","최대 듀티","",0.45],["f","fsw","kHz",100],["r","리플 비율","%",30],["dV","출력 리플","mV",50],["Lm","자화 인덕턴스 Lm","µH",1500],["eta","효율","%",90]],
    calc: v => { const ns=(v.Vo+v.Vf)/(v.Vmin*v.Dmax), Dh=(v.Vo+v.Vf)/(v.Vmax*ns), dI=v.r/100*v.Io, f=v.f*1e3, Im=v.Vmin*v.Dmax/(v.Lm*1e-6*f);
      return [["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["D @Vin,max", Dh, ""], ["출력 인덕터 Lo", v.Vo*(1-Dh)/(f*dI)*1e6, "µH"],
        ["최소 Co", dI/(8*f*v.dV/1e3)*1e6, "µF"], ["자화 전류 피크", Im, "A"], ["1차 피크 전류", (v.Io+dI/2)*ns+Im, "A"],
        ["스위치 Vds", v.Vmax, "V"], ["다이오드 역전압(정류)", v.Vmax*ns, "V"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
  { title: "액티브 클램프 Forward (ACF)", formula: [
     "Ns/Np = (Vo+Vf) / (Vin,min·Dmax)    (Dmax ≈ 0.6~0.7)",
     "D(Vin,max) = (Vo+Vf) / (Vin,max·Ns/Np)",
     "Vclamp = Vin·D / (1 − D)",
     "Vds = Vin / (1 − D)   (고전압/저전압 중 큰 값)",
     "Cc = 1 / (Lm·(2π·fres)²),   fres = fsw / k   (k ≈ 2~4)",
     "Lo = Vo·(1 − D) / (fsw·ΔIL)"],
    inputs: [["Vmin","최소 DC 입력","V",36],["Vmax","최대 DC 입력","V",75],["Vo","출력 전압","V",12],["Io","출력 전류","A",20],["Vf","정류 Vf","V",0.5],
             ["Dmax","최대 듀티","",0.65],["f","fsw","kHz",200],["r","리플 비율","%",30],["dV","출력 리플","mV",50],["Lm","자화 인덕턴스 Lm","µH",100],["k","fres 배수 k","",3],["eta","효율","%",92]],
    calc: v => { const ns=(v.Vo+v.Vf)/(v.Vmin*v.Dmax), Dh=(v.Vo+v.Vf)/(v.Vmax*ns), dI=v.r/100*v.Io, f=v.f*1e3, Lm=v.Lm*1e-6,
        Vds1=v.Vmax/(1-Dh), Vds2=v.Vmin/(1-v.Dmax), fres=f/v.k, Im=v.Vmin*v.Dmax/(Lm*f);
      return [["Ns/Np", ns, ""], ["Np/Ns", 1/ns, ""], ["D @Vin,max", Dh, ""], ["클램프 전압 @Vmax", v.Vmax*Dh/(1-Dh), "V"],
        ["클램프 전압 @Vmin", v.Vmin*v.Dmax/(1-v.Dmax), "V"], ["MOSFET Vds 최대", Math.max(Vds1,Vds2), "V"],
        ["클램프 C(Cc)", 1/(Lm*sq(2*PI*fres))*1e9, "nF"], ["공진 주파수 fres", fres/1e3, "kHz"],
        ["출력 인덕터 Lo", v.Vo*(1-Dh)/(f*dI)*1e6, "µH"], ["최소 Co", dI/(8*f*v.dV/1e3)*1e6, "µF"],
        ["자화 전류 p-p", Im, "A"], ["1차 피크 전류", (v.Io+dI/2)*ns+Im/2, "A"], ["입력 전력", v.Vo*v.Io/(v.eta/100), "W"]]; } },
 ]},
 { id: "oring", name: "리던던시 / ORing", calcs: [
  { title: "ORing 다이오드 vs MOSFET 손실", formula: [
     "다이오드: P = Vf·I + Rd·I²",
     "MOSFET: P = I²·Rds(on),   ΔV = I·Rds(on)",
     "절감 전력 = Pdiode − Pmos,   효율 개선 = ΔP / (Vo·I)"],
    inputs: [["I","부하(분담) 전류","A",20],["Vf","다이오드 Vf","V",0.5],["Rd","다이오드 동저항","mΩ",10],["Rds","MOSFET Rds(on) (고온)","mΩ",3],["Vo","버스 전압","V",12]],
    calc: v => { const Pd=v.Vf*v.I+v.Rd/1e3*sq(v.I), Pm=sq(v.I)*v.Rds/1e3;
      return [["다이오드 손실", Pd, "W"], ["다이오드 전압강하", v.Vf+v.Rd/1e3*v.I, "V"], ["MOSFET 손실", Pm, "W"], ["MOSFET 전압강하", v.I*v.Rds/1e3, "V"],
        ["절감 전력", Pd-Pm, "W"], ["효율 개선", (Pd-Pm)/(v.Vo*v.I)*100, "%"]]; } },
  { title: "ORing MOSFET 선정", formula: ["Rds(on),max = ΔVtarget / I", "P = I²·Rds(on)", "Vds ≥ Vbus·(1+마진)"],
    inputs: [["I","최대 전류","A",30],["dV","허용 전압강하","mV",60],["Vbus","버스 전압","V",12],["m","전압 마진","%",50],["Rja","Rθja","°C/W",40],["Ta","주위 온도","°C",55]],
    calc: v => { const R=v.dV/1e3/v.I, Tj=v.Ta+sq(v.I)*R*v.Rja; return [["필요 Rds(on) 이하(고온)", R*1e3, "mΩ"], ["손실", sq(v.I)*R, "W"], ["최소 Vds 정격", v.Vbus*(1+v.m/100), "V"],
      ["접합 온도 추정", Tj, "°C", Tj>125]]; } },
  { title: "드룹 전류 분담 (2 모듈)", formula: [
     "Vi' = Vi − Vf     (ORing 전압강하)",
     "Vbus = (V1'/R1 + V2'/R2 − Iload) / (1/R1 + 1/R2)",
     "Ii = (Vi' − Vbus) / Ri",
     "한 쪽 전류가 음수면 → 높은 모듈이 단독 공급"],
    inputs: [["V1","모듈1 출력 전압","V",12.05],["V2","모듈2 출력 전압","V",11.95],["R1","모듈1 출력 저항","mΩ",20],["R2","모듈2 출력 저항","mΩ",20],["Iload","부하 전류","A",30],["Vf","ORing 강하","V",0.3]],
    calc: v => { const a=v.V1-v.Vf, b=v.V2-v.Vf, R1=v.R1/1e3, R2=v.R2/1e3;
      let Vb=(a/R1+b/R2-v.Iload)/(1/R1+1/R2), i1=(a-Vb)/R1, i2=(b-Vb)/R2, solo=false;
      if (i2<0) { i1=v.Iload; i2=0; Vb=a-R1*v.Iload; solo=true; } else if (i1<0) { i2=v.Iload; i1=0; Vb=b-R2*v.Iload; solo=true; }
      return [["버스 전압", Vb, "V"], ["모듈1 전류", i1, "A"], ["모듈2 전류", i2, "A"], ["모듈1 분담", i1/v.Iload*100, "%"], ["모듈2 분담", i2/v.Iload*100, "%"],
        ["단독 공급 여부", solo?1:0, "1=단독", solo]]; } },
  { title: "드룹 저항 / N+1 용량", formula: [
     "Rdroop = (droop% · Vo) / Irated",
     "필요 모듈 N = ceil(Iload / Imod),   구성 = N+1",
     "정상 시 부하율 = Iload / ((N+1)·Imod)",
     "1대 고장 시 부하율 = Iload / (N·Imod)"],
    inputs: [["Vo","출력 전압","V",12],["dp","드룹 %","%",2],["Ir","모듈 정격 전류","A",25],["Iload","부하 전류","A",60]],
    calc: v => { const N=Math.ceil(v.Iload/v.Ir);
      return [["Rdroop", v.dp/100*v.Vo/v.Ir*1e3, "mΩ"], ["필요 모듈 N", N, "대"], ["N+1 구성", N+1, "대"],
        ["정상 시 부하율", v.Iload/((N+1)*v.Ir)*100, "%"], ["1대 고장 시 부하율", v.Iload/(N*v.Ir)*100, "%", v.Iload/(N*v.Ir)>1],
        ["모듈당 전류(정상)", v.Iload/(N+1), "A"]]; } },
 ]},
]},

{ name: "부품 설계", tabs: [
 { id: "mag", name: "트랜스 / 인덕터", calcs: [
  { title: "코어 선정 (Ap 법)", formula: ["E = ½·L·Ipk²", "Ap = Ae·Aw = 2E·10⁴ / (Bmax·J·Ku)   [cm⁴]", "(J: A/cm², Bmax: T)"],
    inputs: [["L","인덕턴스","µH",500],["I","피크 전류","A",3],["B","Bmax","mT",300],["J","전류 밀도","A/mm²",4],["Ku","창 사용률 Ku","",0.3]],
    calc: v => { const E=0.5*v.L*1e-6*sq(v.I);
      return [["저장 에너지 E", E*1e6, "µJ"], ["필요 Ap", 2*E*1e4/(v.B/1e3*v.J*100*v.Ku), "cm⁴"]]; } },
  { title: "권수 · 에어갭", formula: ["N = L·Ipk / (Bmax·Ae)", "lg = µ0·N²·Ae / L", "AL = L / N²"],
    inputs: [["L","인덕턴스","µH",500],["I","피크 전류","A",3],["B","Bmax","mT",300],["Ae","코어 유효 단면적 Ae","mm²",60]],
    calc: v => { const N=v.L*1e-6*v.I/(v.B/1e3*v.Ae*1e-6), lg=MU0*N*N*v.Ae*1e-6/(v.L*1e-6);
      return [["권수 N", N, "T"], ["에어갭 lg", lg*1e3, "mm"], ["AL", v.L*1e3/(N*N), "nH/T²"]]; } },
  { title: "자속밀도 확인 / 구리 손실", formula: ["Bpk = L·Ipk / (N·Ae)", "Pcu = Irms²·Rdc"],
    inputs: [["L","인덕턴스","µH",500],["I","피크 전류","A",3],["N","권수","T",40],["Ae","Ae","mm²",60],["Irms","rms 전류","A",2],["Rdc","권선 DC 저항","mΩ",80]],
    calc: v => [["Bpk", v.L*1e-6*v.I/(v.N*v.Ae*1e-6)*1e3, "mT"], ["구리 손실", sq(v.Irms)*v.Rdc/1e3, "W"]] },
 ]},
 { id: "caplife", name: "캐패시터 수명 계산", custom: true, calcs: [] },
 { id: "cap", name: "커패시터", calcs: [
  { title: "입력 벌크 커패시터 (AC 라인)", formula: [
     "Pin = Po/η",
     "tc = (π/2 − asin(Vmin/Vpk)) / (2π·fL)",
     "td = 1/(2fL) − tc",
     "Cin = 2·Pin·td / (Vpk² − Vmin²)"],
    inputs: [["Vac","최소 AC 입력(rms)","V",85],["Vmin","벌크 최저 전압","V",90],["Po","출력 전력","W",30],["eta","효율","%",85],["fL","라인 주파수","Hz",50]],
    calc: v => { const Vpk=v.Vac*Math.SQRT2, Pin=v.Po/(v.eta/100), tc=(PI/2-Math.asin(Math.min(1,v.Vmin/Vpk)))/(2*PI*v.fL), td=1/(2*v.fL)-tc;
      return [["Vpk", Vpk, "V"], ["입력 전력", Pin, "W"], ["도통 시간 tc", tc*1e3, "ms"], ["Cin 최소", 2*Pin*td/(sq(Vpk)-sq(v.Vmin))*1e6, "µF"]]; } },
  { title: "홀드업(유지) 시간", formula: ["C = 2·Pin·t / (V1² − V2²)", "t = C·(V1² − V2²) / (2·Pin)"],
    inputs: [["Pin","입력 전력","W",40],["V1","초기 전압","V",380],["V2","최저 전압","V",300],["t","요구 유지 시간","ms",20],["C","보유 C","µF",100]],
    calc: v => [["필요 C", 2*v.Pin*v.t/1e3/(sq(v.V1)-sq(v.V2))*1e6, "µF"], ["보유 C의 유지시간", v.C*1e-6*(sq(v.V1)-sq(v.V2))/(2*v.Pin)*1e3, "ms"]] },
  { title: "출력 리플 전압 (ESR + 용량)", formula: ["ΔVo = ΔI·ESR + ΔI / (8·fsw·C)"],
    inputs: [["dI","리플 전류 ΔI","A",1],["ESR","ESR","mΩ",50],["C","C","µF",470],["f","스위칭 주파수","kHz",100]],
    calc: v => { const a=v.dI*v.ESR/1e3, b=v.dI/(8*v.f*1e3*v.C*1e-6);
      return [["ESR 성분", a*1e3, "mV"], ["용량 성분", b*1e3, "mV"], ["합계(최대)", (a+b)*1e3, "mV"]]; } },
 ]},
]},

{ name: "손실 · 열", tabs: [
 { id: "loss", name: "소자 손실 / 열", calcs: [
  { title: "MOSFET 손실", formula: [
     "Pcond = Irms²·Rds(on)",
     "Psw = ½·Vds·Id·(tr+tf)·fsw",
     "Pgate = Qg·Vgs·fsw",
     "Pcoss = ½·Coss·Vds²·fsw"],
    inputs: [["Irms","rms 전류","A",1.5],["Rds","Rds(on) (고온)","mΩ",800],["Vds","Vds","V",400],["Id","턴오프 전류","A",2.5],
             ["t","tr+tf","ns",40],["f","fsw","kHz",65],["Qg","Qg","nC",20],["Vgs","Vgs","V",12],["Coss","Coss","pF",40]],
    calc: v => { const f=v.f*1e3, a=sq(v.Irms)*v.Rds/1e3, b=0.5*v.Vds*v.Id*v.t*1e-9*f, c=v.Qg*1e-9*v.Vgs*f, d=0.5*v.Coss*1e-12*sq(v.Vds)*f;
      return [["도통 손실", a, "W"], ["스위칭 손실", b, "W"], ["게이트 구동", c, "W"], ["Coss 손실", d, "W"], ["합계", a+b+c+d, "W"]]; } },
  { title: "다이오드 손실", formula: ["Pcond = Vf·Iavg + Rd·Irms²", "Prr = Qrr·Vr·fsw"],
    inputs: [["Vf","Vf","V",0.6],["Iavg","평균 전류","A",2],["Rd","동저항","mΩ",20],["Irms","rms 전류","A",3.5],["Qrr","Qrr","nC",30],["Vr","역전압","V",50],["f","fsw","kHz",100]],
    calc: v => { const a=v.Vf*v.Iavg+v.Rd/1e3*sq(v.Irms), b=v.Qrr*1e-9*v.Vr*v.f*1e3; return [["도통 손실", a, "W"], ["회복 손실", b, "W"], ["합계", a+b, "W"]]; } },
  { title: "접합 온도 / 방열판", formula: ["Tj = Ta + P·(Rθjc + Rθcs + Rθsa)", "Rθsa,req = (Tj − Ta)/P − Rθjc − Rθcs"],
    inputs: [["P","손실","W",3],["Ta","주위 온도","°C",50],["Tj","허용 Tj","°C",125],["Rjc","Rθjc","°C/W",2.5],["Rcs","Rθcs","°C/W",0.5],["Rsa","보유 Rθsa","°C/W",15]],
    calc: v => [["현재 Tj", v.Ta+v.P*(v.Rjc+v.Rcs+v.Rsa), "°C", v.Ta+v.P*(v.Rjc+v.Rcs+v.Rsa)>v.Tj], ["필요 Rθsa", (v.Tj-v.Ta)/v.P-v.Rjc-v.Rcs, "°C/W"]] },
  { title: "RCD 스너버 (Flyback 클램프)", formula: [
     "P = ½·Llk·Ipk²·fsw·Vc / (Vc − Vor)",
     "R = Vc² / P",
     "C = Vc / (ΔVc·R·fsw)"],
    inputs: [["Llk","누설 인덕턴스","µH",5],["Ipk","1차 피크","A",2.5],["f","fsw","kHz",65],["Vor","반사 전압","V",100],["Vc","클램프 전압","V",150],["dVc","리플 ΔVc","V",10]],
    calc: v => { const f=v.f*1e3, P=0.5*v.Llk*1e-6*sq(v.Ipk)*f*v.Vc/(v.Vc-v.Vor), R=sq(v.Vc)/P;
      return [["스너버 손실 P", P, "W", v.Vc<=v.Vor], ["R", R/1e3, "kΩ"], ["C", v.Vc/(v.dVc*R*f)*1e9, "nF"]]; } },
  { title: "권선 (표피 효과)", formula: ["δ = 66.2/√f  [mm, f: Hz]", "권장 소선 직경 d ≤ 2δ", "A = I/J,  가닥수 = A / (π/4·d²)"],
    inputs: [["f","주파수","kHz",100],["I","rms 전류","A",2],["J","전류 밀도","A/mm²",4],["d","소선 직경","mm",0.2]],
    calc: v => { const dl=66.2/Math.sqrt(v.f*1e3), A=v.I/v.J;
      return [["표피 깊이 δ", dl, "mm"], ["권장 최대 d(2δ)", 2*dl, "mm"], ["필요 단면적", A, "mm²"], ["필요 가닥수", Math.ceil(A/(PI/4*sq(v.d))), "가닥"]]; } },
 ]},
]},

{ name: "제어", tabs: [
 { id: "ctl", name: "피드백 / 보상", calcs: [
  { title: "피드백 분압 저항 (하단 가변저항 · TL431)", fig: FIG.divider, formula: [
     "Vo = Vref·(1 + Rtop / Rbot)",
     "Rtop = R1 + R2                    (상단 직렬 2개)",
     "Rbot = R3 + Rv                    (하단 직렬 2개, 맨 아래 Rv 가 가변저항)",
     "목표 Vo 에 필요한 Rbot = Rtop / (Vo/Vref − 1),   필요한 Rv = Rbot − R3",
     "가변저항 위치 x(0~100%) 일 때:  Rv = x · Rv전체,   Vo(x) = Vref·(1 + Rtop / (R3 + x·Rv전체))",
     "※ 0% = 가변저항을 0 Ω 으로, 100% = 전체 저항값으로 맞춘 상태"],
    inputs: [["Vo","목표 Vo","V",12],["Vref","Vref (TL431=2.5)","V",2.5],["RT1","R1 (상단 직렬 ①)","kΩ",20],["RT2","R2 (상단 직렬 ②)","kΩ",18],
             ["RB1","R3 (하단 직렬 ① 고정)","kΩ",5],["RV","가변저항 Rv 전체값 (하단 직렬 ②)","kΩ",10]],
    calc: v => { const Rtop = v.RT1 + v.RT2, vo = x => v.Vref * (1 + Rtop / (v.RB1 + x * v.RV));
      const RbotReq = Rtop / (v.Vo / v.Vref - 1), RvReq = RbotReq - v.RB1, pct = RvReq / v.RV * 100;
      const at = x => "Vo @ " + (x * 100) + "% (Rv = " + fmt(x * v.RV) + " kΩ)";
      return [["상단 합성 Rtop = R1 + R2", Rtop, "kΩ"], ["목표 Vo 에 필요한 하단 Rbot", RbotReq, "kΩ"],
        ["필요한 가변저항 값 Rv", RvReq, "kΩ", !(RvReq >= 0)], ["필요한 가변저항 위치", pct, "%", !(pct >= 0 && pct <= 100)],
        [at(0), vo(0), "V"], [at(0.5), vo(0.5), "V"], [at(1), vo(1), "V"]]; } },
  { title: "출력 LC 필터 극점 / ESR 영점", formula: ["f0 = 1/(2π√(L·C))", "fESR = 1/(2π·ESR·C)"],
    inputs: [["L","L","µH",22],["C","C","µF",470],["ESR","ESR","mΩ",50]],
    calc: v => [["LC 극점 f0", 1/(2*PI*Math.sqrt(v.L*1e-6*v.C*1e-6)), "Hz"], ["ESR 영점", 1/(2*PI*v.ESR/1e3*v.C*1e-6)/1e3, "kHz"]] },
  { title: "Boost / Flyback(CCM) RHP 영점", formula: ["Boost: fRHPZ = (1−D)²·R / (2π·L·D)", "교차주파수 fc ≤ fRHPZ / 5 ~ fRHPZ / 3"],
    inputs: [["D","듀티 D","",0.5],["R","부하 저항 Vo/Io","Ω",24],["L","L","µH",47]],
    calc: v => { const f=sq(1-v.D)*v.R/(2*PI*v.L*1e-6*v.D); return [["fRHPZ", f/1e3, "kHz"], ["권장 fc 상한(1/5)", f/5e3, "kHz"]]; } },
  { title: "Type-II 보상기 (오피앰프)", formula: ["fz = 1/(2π·Rf·Cf)", "fp ≈ 1/(2π·Rf·Cp)", "Gmid = Rf/Ri",
     "교차주파수 권장: fc ≈ fsw/10"],
    inputs: [["Rf","Rf","kΩ",47],["Cf","Cf","nF",4.7],["Cp","Cp","pF",470],["Ri","Ri","kΩ",10],["f","fsw","kHz",100]],
    calc: v => { const Rf=v.Rf*1e3, Cf=v.Cf*1e-9, Cp=v.Cp*1e-12;
      return [["영점 fz", 1/(2*PI*Rf*Cf), "Hz"], ["극점 fp", 1/(2*PI*Rf*Cp*Cf/(Cf+Cp))/1e3, "kHz"],
        ["중역 이득", 20*Math.log10(v.Rf/v.Ri), "dB"], ["권장 fc", v.f/10, "kHz"]]; } },
  { title: "출력 소프트스타트 / 전류 센스", formula: ["Rsense = Vcs / Ipk", "Psense = Irms²·Rsense", "tss = C·ΔV / Iss"],
    inputs: [["Vcs","센스 임계 Vcs","V",1],["Ipk","피크 전류","A",2.5],["Irms","rms 전류","A",1.5],["C","SS 커패시터","nF",100],["dV","SS 전압","V",1.5],["Iss","SS 전류","µA",10]],
    calc: v => { const R=v.Vcs/v.Ipk; return [["Rsense", R*1e3, "mΩ"], ["Rsense 손실", sq(v.Irms)*R, "W"], ["소프트스타트 시간", v.C*1e-9*v.dV/(v.Iss*1e-6)*1e3, "ms"]]; } },
 ]},
]},
];

/* =====================================================================
   렌더링
   ===================================================================== */
const $ = s => document.querySelector(s);
const allTabs = GROUPS.flatMap(g => g.tabs);
let current = localStorage.getItem("smps.tab") || allTabs[0].id;
if (!allTabs.some(t => t.id === current)) current = allTabs[0].id;

function fmt(x) {
  if (typeof x !== "number" || !isFinite(x)) return "—";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e6 || a < 1e-3) return x.toExponential(3);
  return String(parseFloat(x.toPrecision(4)));
}

let openGroups;
try { openGroups = new Set(JSON.parse(localStorage.getItem("smps.groups") || "null")); } catch (e) { openGroups = new Set(); }
if (!openGroups.size) { const g = GROUPS.find(g => g.tabs.some(t => t.id === current)); if (g) openGroups.add(g.name); }
const saveGroups = () => { try { localStorage.setItem("smps.groups", JSON.stringify([...openGroups])); } catch (e) {} };

function renderTabs() {
  const q = $("#search").value.trim().toLowerCase();
  const nav = $("#tabs"); nav.innerHTML = "";
  GROUPS.forEach(g => {
    const list = g.tabs.filter(t => !q || t.name.toLowerCase().includes(q) ||
      t.calcs.some(c => c.title.toLowerCase().includes(q) || c.formula.join(" ").toLowerCase().includes(q)));
    if (!list.length) return;
    const open = q ? true : openGroups.has(g.name);
    const h = document.createElement("button"); h.className = "grp" + (open ? " open" : "");
    h.innerHTML = '<span class="arr">▸</span><span></span>'; h.children[1].textContent = g.name;
    h.onclick = () => { openGroups.has(g.name) ? openGroups.delete(g.name) : openGroups.add(g.name); saveGroups(); renderTabs(); };
    nav.appendChild(h);
    if (!open) return;
    list.forEach(t => {
      const b = document.createElement("button");
      b.className = "tab sub" + (t.id === current ? " on" : ""); b.textContent = t.name;
      b.onclick = () => { current = t.id; localStorage.setItem("smps.tab", current); renderTabs(); renderMain(); };
      nav.appendChild(b);
    });
  });
}

function renderMain() {
  const tab = allTabs.find(t => t.id === current), main = $("#main");
  main.innerHTML = ""; main.scrollTop = 0;
  if (tab.custom) { (tab.id === "datasheet" ? renderDatasheet : tab.id === "caplife" ? renderCapLife : renderCalendar)(main); return; }
  const h = document.createElement("h1"); h.textContent = tab.name; main.appendChild(h);
  if (typeof renderWaveCard === "function") { const wc = renderWaveCard(tab.id); if (wc) main.appendChild(wc); }

  tab.calcs.forEach((c, ci) => {
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<h2><span class="ttl"></span><button class="fbtn" type="button" title="공식 보기/숨기기" aria-expanded="false">ƒ(x)</button><button class="fbtn rbtn" type="button" title="기본값으로 초기화">↺ Reset</button></h2><pre class="formula" hidden></pre><div class="cols"><div class="ins"></div><div class="outs"></div></div>`;
    card.querySelector(".ttl").textContent = c.title;
    if (c.fig) { const fg = document.createElement("div"); fg.className = "fig"; fg.innerHTML = c.fig; card.insertBefore(fg, card.querySelector(".cols")); }   // 회로 그림
    const fpre = card.querySelector(".formula"), fbtn = card.querySelector(".fbtn");
    fpre.textContent = c.formula.join("\n");
    fbtn.onclick = () => { fpre.hidden = !fpre.hidden; fbtn.classList.toggle("on", !fpre.hidden); fbtn.setAttribute("aria-expanded", String(!fpre.hidden)); };
    const ins = card.querySelector(".ins"), outs = card.querySelector(".outs");
    const els = {};
    c.inputs.forEach(([id, label, unit, def]) => {
      const key = `smps.in.${tab.id}.${ci}.${id}`, saved = localStorage.getItem(key);
      const row = document.createElement("div"); row.className = "f";
      row.innerHTML = `<label></label><input type="number" step="any"><span class="u"></span>`;
      row.querySelector("label").textContent = label; row.querySelector(".u").textContent = unit;
      const inp = row.querySelector("input"); inp.value = saved ?? def;
      inp.oninput = () => { localStorage.setItem(key, inp.value); update(); };
      els[id] = inp; ins.appendChild(row);
    });
    function update() {
      const v = {}; for (const k in els) v[k] = parseFloat(els[k].value);
      outs.innerHTML = "";
      let rows; try { rows = c.calc(v); } catch (e) { rows = []; }
      (window.__calcState = window.__calcState || {})[tab.id + ":" + ci] = { v, out: rows };     // 파형 입력과 연동용
      window.dispatchEvent(new CustomEvent("smps-calc", { detail: { tab: tab.id, ci, v, out: rows } }));
      rows.forEach(([l, val, u, w]) => {
        const r = document.createElement("div"); r.className = "o" + (w ? " warn" : "");
        r.innerHTML = `<span></span><b title="클릭: 계산기에 입력"></b><span class="u"></span>`;
        r.children[0].textContent = l; r.children[1].textContent = fmt(val); r.children[2].textContent = u || "";
        r.children[1].onclick = () => { if (isFinite(val)) insertCalc(String(parseFloat(val.toPrecision(8)))); };
        outs.appendChild(r);
      });
      const hint = document.createElement("div"); hint.className = "hint"; hint.textContent = (c.note ? c.note + "\n" : "") + "결과 값을 클릭하면 계산기에 입력됩니다."; hint.style.whiteSpace = "pre-line";
      outs.appendChild(hint);
    }
    card.querySelector(".rbtn").onclick = () => {
      c.inputs.forEach(([id, , , def]) => { els[id].value = def; try { localStorage.removeItem(`smps.in.${tab.id}.${ci}.${id}`); } catch (e) {} });
      update();
    };
    update();
    if (c.title.startsWith("RMS 전류")) main.appendChild(rnetCard());                       // 직·병렬 조합(nS mP) 카드 (RMS 카드 앞)
    main.appendChild(card);
  });
}

$("#search").oninput = renderTabs;

/* =====================================================================
   공학용 계산기
   ===================================================================== */
let deg = true, ans = 0;
const expr = $("#expr"), res = $("#res");
const toRad = x => deg ? x * PI / 180 : x, fromRad = x => deg ? x * 180 / PI : x;
const scope = {
  sin: x => Math.sin(toRad(x)), cos: x => Math.cos(toRad(x)), tan: x => Math.tan(toRad(x)),
  asin: x => fromRad(Math.asin(x)), acos: x => fromRad(Math.acos(x)), atan: x => fromRad(Math.atan(x)),
  ln: Math.log, log: Math.log10, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, cbrt: Math.cbrt,
};
function evaluate(s) {
  s = s.replace(/×/g, "*").replace(/÷/g, "/").replace(/π/g, "(" + PI + ")").replace(/ℯ/g, "(" + Math.E + ")")
       .replace(/√/g, "sqrt").replace(/\^/g, "**").replace(/(\d+(?:\.\d+)?)%/g, "($1/100)")
       .replace(/\bAns\b/g, "(" + ans + ")");
  const names = Object.keys(scope);
  const stripped = s.replace(new RegExp("\\b(" + names.join("|") + ")\\b", "g"), "");
  if (!/^[0-9+\-*/().,\se]*$/.test(stripped)) throw new Error("잘못된 수식");
  // 괄호 자동 보정
  const open = (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
  if (open > 0) s += ")".repeat(open);
  const val = Function(...names, `"use strict"; return (${s});`)(...names.map(n => scope[n]));
  if (typeof val !== "number" || isNaN(val)) throw new Error("계산 불가");
  return val;
}
function run() {
  const s = expr.value.trim(); if (!s) return;
  try { const v = evaluate(s); ans = v; res.className = "res"; res.textContent = fmt2(v); }
  catch (e) { res.className = "res err"; res.textContent = e.message; }
}
function fmt2(v) { return !isFinite(v) ? String(v) : (Math.abs(v) >= 1e12 || (v !== 0 && Math.abs(v) < 1e-6)) ? v.toExponential(8) : String(parseFloat(v.toPrecision(12))); }
function insertCalc(t) {
  const a = expr.selectionStart ?? expr.value.length, b = expr.selectionEnd ?? a;
  expr.value = expr.value.slice(0, a) + t + expr.value.slice(b);
  const p = a + t.length; expr.focus(); expr.setSelectionRange(p, p);
}
const KEYS = [
  ["sin(", "sin", "fn"], ["cos(", "cos", "fn"], ["tan(", "tan", "fn"], ["ln(", "ln", "fn"], ["log(", "log", "fn"],
  ["asin(", "asin", "fn"], ["acos(", "acos", "fn"], ["atan(", "atan", "fn"], ["exp(", "eˣ", "fn"], ["√(", "√", "fn"],
  ["^2", "x²", "fn"], ["^", "xʸ", "fn"], ["^(-1)", "1/x", "fn"], ["π", "π", "fn"], ["ℯ", "e", "fn"],
  ["(", "(", "op"], [")", ")", "op"], ["e", "EE", "op"], ["%", "%", "op"], ["BS", "⌫", "op"],
  ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷", "op"], ["C", "C", "op"],
  ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×", "op"], ["Ans", "Ans", "op"],
  ["1", "1"], ["2", "2"], ["3", "3"], ["-", "−", "op"], ["+/-", "±", "op"],
  ["0", "0"], [".", "."], [",", ",", "op"], ["+", "+", "op"], ["=", "=", "eq"],
];
KEYS.forEach(([k, label, cls]) => {
  const b = document.createElement("button"); b.textContent = label; if (cls) b.className = cls;
  b.onclick = () => {
    if (k === "=") run();
    else if (k === "C") { expr.value = ""; res.textContent = "0"; res.className = "res"; }
    else if (k === "BS") { const a = expr.selectionStart; if (a > 0) { expr.value = expr.value.slice(0, a - 1) + expr.value.slice(expr.selectionEnd); expr.setSelectionRange(a - 1, a - 1); } expr.focus(); }
    else if (k === "+/-") expr.value = expr.value.startsWith("-") ? expr.value.slice(1) : "-" + expr.value;
    else insertCalc(k);
  };
  $("#keys").appendChild(b);
});
expr.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); run(); } });
$("#angle").onclick = e => { deg = !deg; e.target.textContent = deg ? "DEG" : "RAD"; run(); };

/* =====================================================================
   메모장 (자동 저장)
   ===================================================================== */
const memo = $("#memo"), memoDate = $("#memoDate"), memoState = $("#memoState");
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
let cal = {};
try { cal = JSON.parse(localStorage.getItem("smps.cal") || "{}"); } catch (e) {}
const persist = () => { try { localStorage.setItem("smps.cal", JSON.stringify(cal)); } catch (e) {} };
let selDate = ymd(new Date()), dirty = false;
let view = new Date(); view.setDate(1);

function setState() {
  memoState.textContent = dirty ? "● 저장 안 됨" : (cal[selDate] ? "저장됨" : "");
}
function loadDate(d) {
  selDate = d; memoDate.value = d; memo.value = cal[d] || ""; dirty = false; setState();
}
function selectDate(d) {
  if (d === selDate) return true;
  if (dirty && !confirm("저장하지 않은 내용이 있습니다. 버리고 이동할까요?")) { memoDate.value = selDate; return false; }
  loadDate(d);
  if (current === "calendar") renderMain();
  return true;
}

/* 날짜 크게 보기 (모달) */
function openDay(key, editing) {
  closeDay();
  const [y, m, d] = key.split("-").map(Number);
  const wd = "일월화수목금토"[new Date(y, m - 1, d).getDay()];
  const ov = document.createElement("div"); ov.className = "ov"; ov.id = "dayModal";
  ov.innerHTML = `<div class="modal"><div class="mh"><b></b><span class="spacer"></span><button class="chip" data-a="prev">◀ 전날</button><button class="chip" data-a="next">다음날 ▶</button><button class="chip" data-a="close">닫기 ✕</button></div><div class="mb"></div><div class="mf"></div></div>`;
  ov.querySelector("b").textContent = `${y}년 ${m}월 ${d}일 (${wd})`;
  const body = ov.querySelector(".mb"), foot = ov.querySelector(".mf");
  const btn = (t, fn, cls) => { const b = document.createElement("button"); b.className = "chip " + (cls || ""); b.textContent = t; b.onclick = fn; foot.appendChild(b); };
  if (editing) {
    const ta = document.createElement("textarea"); ta.value = cal[key] || ""; body.appendChild(ta); setTimeout(() => ta.focus(), 0);
    btn("저장", () => { if (ta.value.trim()) cal[key] = ta.value; else delete cal[key]; persist(); loadDate(key); renderMain(); openDay(key); }, "primary");
    btn("취소", () => openDay(key));
  } else {
    const p = document.createElement("div"); p.className = cal[key] ? "txt" : "txt empty";
    p.textContent = cal[key] || "(이 날짜에 작성된 내용이 없습니다)"; body.appendChild(p);
    btn("수정", () => openDay(key, true), "primary");
  }
  ov.onclick = e => {
    if (e.target === ov) return closeDay();
    const a = e.target.dataset && e.target.dataset.a; if (!a) return;
    if (a === "close") return closeDay();
    const n = new Date(y, m - 1, d + (a === "next" ? 1 : -1)), nk = ymd(n);
    if (!selectDate(nk)) return;
    view = new Date(n.getFullYear(), n.getMonth(), 1); renderMain(); openDay(nk);
  };
  document.body.appendChild(ov);
}
function closeDay() { const o = document.getElementById("dayModal"); if (o) o.remove(); }
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDay(); });
memo.oninput = () => { dirty = true; setState(); };
memoDate.onchange = () => { if (memoDate.value) { selectDate(memoDate.value); const [y, m] = memoDate.value.split("-"); view = new Date(+y, +m - 1, 1); if (current === "calendar") renderMain(); } else memoDate.value = selDate; };
$("#memoSave").onclick = () => {
  const t = memo.value.trim();
  if (t) cal[selDate] = memo.value; else delete cal[selDate];
  persist(); dirty = false; setState();
  if (current === "calendar") renderMain();
};
$("#memoDel").onclick = () => {
  if (!cal[selDate] && !memo.value) return;
  if (!confirm(selDate + " 메모를 삭제할까요?")) return;
  delete cal[selDate]; persist(); memo.value = ""; dirty = false; setState();
  if (current === "calendar") renderMain();
};
$("#memoTxt").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([memo.value], { type: "text/plain;charset=utf-8" }));
  a.download = `smps-memo-${selDate}.txt`; a.click(); URL.revokeObjectURL(a.href);
};
window.addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

function renderCalendar(main) {
  const y = view.getFullYear(), m = view.getMonth(), today = ymd(new Date());
  const head = document.createElement("div"); head.className = "cal-head";
  const mk = (t, fn) => { const b = document.createElement("button"); b.className = "chip"; b.textContent = t; b.onclick = fn; return b; };
  const title = document.createElement("h1"); title.textContent = `${y}년 ${m + 1}월`;
  head.append(mk("◀", () => { view = new Date(y, m - 1, 1); renderMain(); }), title,
    mk("▶", () => { view = new Date(y, m + 1, 1); renderMain(); }),
    mk("오늘", () => { const n = new Date(); view = new Date(n.getFullYear(), n.getMonth(), 1); selectDate(ymd(n)); renderMain(); }));
  main.appendChild(head);
  const grid = document.createElement("div"); grid.className = "cal";
  "일월화수목금토".split("").forEach(c => { const e = document.createElement("div"); e.className = "dow"; e.textContent = c; grid.appendChild(e); });
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i), key = ymd(d);
    if (i >= 35 && d.getMonth() !== m) break;
    const c = document.createElement("div");
    c.className = "d" + (d.getMonth() !== m ? " out" : "") + (key === today ? " today" : "") + (key === selDate ? " sel" : "") + (d.getDay() === 0 ? " sun" : "");
    const n = document.createElement("span"); n.className = "n"; n.textContent = d.getDate(); c.appendChild(n);
    if (cal[key]) { const t = document.createElement("div"); t.className = "t"; t.textContent = cal[key]; c.appendChild(t); }
    c.onclick = () => { if (selectDate(key)) openDay(key); };
    grid.appendChild(c);
  }
  main.appendChild(grid);
  const hint = document.createElement("div"); hint.className = "hint";
  hint.textContent = "날짜를 클릭하면 해당 날짜의 내용이 크게 열립니다. 새로 적으려면 우측 메모장에 쓰고 [저장]을 누르세요.";
  main.appendChild(hint);
}

loadDate(selDate);
renderTabs(); renderMain();
