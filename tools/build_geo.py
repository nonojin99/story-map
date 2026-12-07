"""후한 말 13주 근사 지도 생성.
군(郡) 치소 좌표로 보로노이 셀을 만들고, 중국 육지 ∩ 치소 주변 반경으로 잘라 주(州)별로 합친다.
정밀 역사지도가 아니라 '대략적 범위' 표현용."""
import json, math
from shapely.geometry import shape, Point, Polygon, MultiPolygon, LineString, box
from shapely.ops import unary_union
from scipy.spatial import Voronoi
import numpy as np

LON0, LAT0, K = 92.0, 44.0, 22.0
COS = math.cos(math.radians(34))
def P(lon, lat): return ((lon - LON0) * COS * K, (LAT0 - lat) * K)

# (id, 이름, 주, lat, lon)
C = [
 # 사례(司隷)
 ("luoyang","낙양","sili",34.68,112.45),("changan","장안","sili",34.27,108.95),("hongnong","홍농","sili",34.55,110.9),
 ("henei","하내","sili",35.1,113.2),("hedong","하동","sili",35.1,111.1),("fengyi","풍익","sili",34.85,109.95),("fufeng","부풍","sili",34.35,107.9),
 # 예주(豫州)
 ("qiao","패국","yu",33.85,115.78),("yingchuan","영천","yu",34.15,113.47),("runan","여남","yu",32.95,114.6),
 ("chen","진국","yu",33.73,114.9),("liang","양국","yu",34.4,115.6),
 # 연주(兗州)
 ("chenliu","진류","yan",34.75,114.4),("dongjun","동군","yan",35.75,115.0),("jiyin","제음","yan",35.05,115.6),
 ("shanyang","산양","yan",35.05,116.35),("taishan","태산","yan",36.15,117.1),("dongping","동평","yan",35.9,116.35),
 # 서주(徐州)
 ("xiapi","하비","xu",34.0,118.1),("pengcheng","팽성","xu",34.27,117.18),("donghai","동해","xu",34.6,118.6),
 ("langya","낭야","xu",35.6,118.8),("guangling","광릉","xu",32.6,119.5),
 # 청주(靑州)
 ("linzi","임치","qing",36.8,118.3),("beihai","북해","qing",36.7,119.2),("donglai","동래","qing",37.3,120.6),
 ("pingyuan","평원","qing",37.2,116.4),("jinan","제남","qing",36.65,117.4),("lean","낙안","qing",37.15,118.1),
 # 기주(冀州)
 ("ye","업","ji",36.3,114.4),("julu","거록","ji",37.2,115.0),("changshan","상산","ji",38.05,114.5),
 ("zhongshan","중산","ji",38.6,115.05),("anping","안평","ji",37.7,115.6),("hejian","하간","ji",38.45,116.1),
 ("qinghe","청하","ji",37.0,115.75),("bohai","발해","ji",38.1,117.0),("zhao","조국","ji",36.6,114.5),
 # 유주(幽州)
 ("ji_city","계","you",39.9,116.4),("zhuo","탁군","you",39.45,115.95),("yuyang","어양","you",40.45,116.9),
 ("youbeiping","우북평","you",40.9,118.7),("liaoxi","요서","you",40.6,120.4),("liaodong","요동","you",41.27,123.17),
 ("shanggu","상곡","you",40.45,115.4),("dai","대군","you",39.85,114.4),("xuantu","현도","you",41.9,124.3),
 # 병주(幷州)
 ("jinyang","진양","bing",37.85,112.55),("shangdang","상당","bing",36.2,113.1),("xihe","서하","bing",37.5,111.1),
 ("yanmen","안문","bing",39.3,112.6),("yunzhong","운중","bing",40.6,111.6),("wuyuan","오원","bing",40.6,109.8),
 ("shuofang","삭방","bing",40.6,107.6),("shangjun","상군","bing",37.6,109.6),("dingxiang","정양","bing",40.2,111.9),
 # 양주(涼州)
 ("longxi","농서","liang",35.4,103.9),("hanyang","한양","liang",34.75,105.5),("anding","안정","liang",35.6,106.7),
 ("beidi","북지","liang",36.8,106.3),("wuwei","무위","liang",37.9,102.6),("zhangye","장액","liang",38.9,100.4),
 ("jiuquan","주천","liang",39.7,98.5),("dunhuang","돈황","liang",40.1,94.7),("jincheng","금성","liang",36.1,103.6),
 ("wudu","무도","liang",33.5,105.4),
 # 익주(益州)
 ("chengdu","성도","yi",30.66,104.06),("hanzhong","한중","yi",33.07,107.03),("ba","파군","yi",29.56,106.55),
 ("guanghan","광한","yi",31.1,104.4),("qianwei","건위","yi",29.5,103.8),("yuexi","월수","yi",27.9,102.3),
 ("yizhoujun","익주군","yi",24.9,102.7),("zangke","장가","yi",26.6,106.7),("yongchang","영창","yi",25.1,99.2),
 ("badong","파동","yi",31.0,109.3),("wenshan","문산","yi",31.7,103.0),
 # 형주(荊州)
 ("nanjun","남군","jing",30.35,112.2),("nanyang","남양","jing",33.0,112.5),("jiangxia","강하","jing",30.8,114.2),
 ("changsha","장사","jing",28.2,112.9),("lingling","영릉","jing",26.4,111.6),("guiyang","계양","jing",25.8,113.0),
 ("wuling","무릉","jing",29.0,111.0),("xiangyang","양양","jing",32.0,112.15),
 # 양주(揚州)
 ("shouchun","수춘","yang",32.58,116.79),("lujiang","여강","yang",31.3,117.0),("danyang","단양","yang",30.95,118.75),
 ("wujun","오군","yang",31.3,120.6),("kuaiji","회계","yang",30.0,120.58),("yuzhang","예장","yang",28.7,115.9),
 ("dongye","동야","yang",26.1,119.3),("lingzhou","예장남부","yang",26.5,116.3),("jianan","회계남부","yang",28.0,119.0),
 # 교주(交州)
 ("cangwu","창오","jiao",23.5,111.3),("nanhai","남해","jiao",23.13,113.26),("yulin","울림","jiao",23.1,109.6),
 ("hepu","합포","jiao",21.66,109.2),("nanhaiE","남해동부","jiao",23.4,116.0),
]
ZHOU = {"sili":"사례","yu":"예주","yan":"연주","xu":"서주","qing":"청주","ji":"기주","you":"유주","bing":"병주",
        "liang":"양주(凉)","yi":"익주","jing":"형주","yang":"양주(揚)","jiao":"교주"}

countries = json.load(open("ne_50m_admin_0_countries.geojson"))
def proj_geom(g):
    def pr(coords): return [P(x, y) for x, y in coords]
    if g.geom_type == "Polygon":
        return Polygon(pr(g.exterior.coords), [pr(i.coords) for i in g.interiors])
    return MultiPolygon([proj_geom(p) for p in g.geoms])
bbox_ll = box(89, 16, 130, 46)
china = None; others = []
for f in countries["features"]:
    g = shape(f["geometry"]).intersection(bbox_ll)
    if g.is_empty: continue
    g = g.buffer(0)
    if f["properties"]["ADMIN"] == "China": china = proj_geom(g)
    elif g.geom_type in ("Polygon", "MultiPolygon"): others.append(proj_geom(g))
land_other = unary_union(others)

pts = np.array([P(lon, lat) for _, _, _, lat, lon in C])
# 바깥 경계를 닫기 위한 먼 점
far = [P(60, 0), P(160, 0), P(60, 80), P(160, 80)]
vor = Voronoi(np.vstack([pts, far]))
R = 2.4 * K
cells = []
for i, (cid, name, zh, lat, lon) in enumerate(C):
    reg = vor.regions[vor.point_region[i]]
    poly = Polygon([vor.vertices[v] for v in reg]) if -1 not in reg else None
    rf = 1.35 if zh in ("liang", "yi", "jiao", "yang") else (0.75 if cid in ("liaodong", "xuantu", "liaoxi") else 1.0)
    disc = Point(pts[i]).buffer(R * rf, 32)
    frontier = box(-1e4, P(0, 42.0)[1], 1e4, P(0, 20.3)[1])  # 북쪽 한계선 ~42°N, 하이난 제외
    cell = poly.intersection(disc).intersection(china).intersection(frontier).buffer(0)
    if cell.geom_type == "GeometryCollection":
        cell = unary_union([g for g in cell.geoms if g.geom_type in ("Polygon", "MultiPolygon")])
    # 여러 조각이면 치소를 포함하거나 가장 큰 조각 + 그 근처만
    if cell.geom_type == "MultiPolygon":
        parts = sorted(cell.geoms, key=lambda g: -g.area)
        cell = unary_union([g for g in parts if g.area > 0.08 * parts[0].area])
    cells.append((cid, name, zh, cell, pts[i]))

def path_of(g, prec=1):
    def ring(cs):
        cs = list(cs)
        return "M" + "L".join(f"{x:.{prec}f},{y:.{prec}f}" for x, y in cs[:-1]) + "Z"
    polys = [g] if g.geom_type == "Polygon" else list(g.geoms)
    out = []
    for p in polys:
        if p.is_empty: continue
        out.append(ring(p.exterior.coords) + "".join(ring(i.coords) for i in p.interiors))
    return "".join(out)

han_area = unary_union([c[3] for c in cells])
out = {"view": [0, 0, round((128 - LON0) * COS * K), round((LAT0 - 17) * K)], "cmd": [], "zhou": [], "rivers": [], "land": "", "china_rest": ""}
for cid, name, zh, cell, (x, y) in cells:
    out["cmd"].append({"id": cid, "n": name, "z": zh, "x": round(x, 1), "y": round(y, 1), "d": path_of(cell.simplify(0.6))})
for zh, zn in ZHOU.items():
    u = unary_union([c[3] for c in cells if c[2] == zh]).buffer(0.3).buffer(-0.3)
    c = u.representative_point() if u.geom_type != "Polygon" else u.centroid
    if not u.contains(c): c = u.representative_point()
    out["zhou"].append({"id": zh, "n": zn, "x": round(c.x, 1), "y": round(c.y, 1), "d": path_of(u.simplify(0.8))})
out["land"] = path_of(land_other.simplify(1.0))
out["china_rest"] = path_of(china.difference(han_area.buffer(0.5)).simplify(1.0))
rivers = json.load(open("ne_50m_rivers_lake_centerlines.geojson"))
for f in rivers["features"]:
    nm = f["properties"].get("name_en") or f["properties"].get("name")
    if nm not in ("Yellow", "Huang", "Yangtze", "Han", "Gan", "Xiang", "Huai", "Wei", "Liao", "Xi", "Min", "Yuan", "Jialing"): continue
    g = f["geometry"]; lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
    for ln in lines:
        pp = [P(x, y) for x, y in ln if 89 < x < 130 and 16 < y < 46]
        if len(pp) < 2: continue
        s = LineString(pp).simplify(0.8)
        out["rivers"].append({"n": nm, "w": 2.2 if nm in ("Yellow", "Huang", "Yangtze") else 1.1,
                              "d": "M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in s.coords)})
# 표시용 좌표(도시·전장)
def xy(lat, lon): x, y = P(lon, lat); return [round(x, 1), round(y, 1)]
out["pt"] = {
 "luoyang": xy(34.68, 112.45), "changan": xy(34.27, 108.95), "zhuo": xy(39.45, 115.95), "julu": xy(37.2, 115.0),
 "guangzong": xy(36.95, 115.15), "changshe": xy(34.2, 113.75), "wan": xy(33.0, 112.53), "xiaquyang": xy(37.9, 115.3),
 "anxi": xy(38.5, 115.2), "ye": xy(36.3, 114.4), "chengdu": xy(30.66, 104.06), "jincheng": xy(36.1, 103.6),
 "hedong": xy(35.1, 111.1), "bohai": xy(38.1, 117.0), "chenliu": xy(34.75, 114.4), "xian_yellow": xy(37.0, 115.0),
 "beimang": xy(34.86, 112.6), "zhongmou": xy(34.72, 113.97), "henei": xy(35.08, 113.4), "lintao": xy(34.5, 103.9),
 "suanzao": xy(35.2, 114.3), "luyang": xy(33.74, 112.9), "hulao": xy(34.85, 113.23), "yangren": xy(34.17, 112.63), "xingyang": xy(34.79, 113.38), "changsha": xy(28.2, 112.97), "jieqiao": xy(36.98, 115.4), "xiangyang": xy(32.01, 112.13), "qua": xy(32.0, 119.57), "mei": xy(34.27, 107.75), "xu": xy(34.03, 113.85), "shan": xy(34.77, 111.2), "tan": xy(34.6, 118.35), "xiaopei": xy(34.73, 116.93), "puyang": xy(35.76, 115.03), "guandu": xy(34.75, 114.1), "baima": xy(35.55, 114.65), "jiangting": xy(32.3, 116.6),
}
json.dump(out, open("geo.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("cmd", len(out["cmd"]), "zhou", len(out["zhou"]), "rivers", len(out["rivers"]), "bytes", len(json.dumps(out, ensure_ascii=False)))
print("view", out["view"])
