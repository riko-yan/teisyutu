// =======================================================
// 1. 準備部分  
// =======================================================
const csvPath = 'usss-musiclist.csv'; 

const chartElement = document.getElementById('chart');
const chart = echarts.init(chartElement);

function csvToArray(csvText) {
  const lines = csvText.trim().split('\n');
  return lines.map(line => line.trim().split(','));
}

// =======================================================
// 2. データを作成する部分
// =======================================================
function buildTreeData(csvArray) {
  const header = csvArray[0];
  const rows = csvArray.slice(1);

  const songNameIndex = 2; // 3列目：曲名
  const vocalIndex    = 3; // 4列目：ボーカル
  const lyricistIndex = 4; // 5列目：作詞
  const composerIndex = 5; // 6列目：作曲
  const arrangerIndex = 6; // 7列目：編曲
  const songTypeIndex = 7; // 8列目：種類

  const vocalMap = {};

  rows.forEach(row => {
    if (!row || row.length <= Math.max(songNameIndex, vocalIndex, lyricistIndex, composerIndex, songTypeIndex)) return;

    const songName = row[songNameIndex]?.trim();
    const vocal    = row[vocalIndex]?.trim();
    const songType = row[songTypeIndex]?.trim();

    if (!vocal || !songName || songType !== "original") return;

    if (!vocalMap[vocal]) {
      vocalMap[vocal] = {};
    }

    const creatorsInRow = [row[lyricistIndex], row[composerIndex]];

    creatorsInRow.forEach(field => {
      if (!field) return;

      const names = field.split(/[、&＆・]/);

      names.forEach(name => {
        const creatorName = name.trim();
        if (!creatorName) return;

        if (!vocalMap[vocal][creatorName]) {
          vocalMap[vocal][creatorName] = [];
        }

        const alreadyExists = vocalMap[vocal][creatorName].some(s => s.name === songName);
        if (!alreadyExists) {
          vocalMap[vocal][creatorName].push({
            name: songName,
            value: 1,
            lyric: row[lyricistIndex]?.trim() || '不明',
            compose: row[composerIndex]?.trim() || '不明',
            arrange: row[arrangerIndex]?.trim() || 'なし'
          });
        }
      });
    });
  });

  return Object.keys(vocalMap).map(vocal => {
    const creators = vocalMap[vocal];

    let vocalColor = '#bdc3c7';
    if (vocal === "うらたぬき") {
      vocalColor = '#7bc676';
    } else if (vocal === "志麻") {
      vocalColor = '#9b59b6';
    } else if (vocal === "となりの坂田。") {
      vocalColor = '#e74c3c';
    } else if (vocal === "センラ") {
      vocalColor = '#f1c40f';
    } else if (vocal === "うらさか") {
      vocalColor = new echarts.graphic.LinearGradient(0, 0, 1, 1, [
        { offset: 0, color: '#7bc676' },
        { offset: 1, color: '#e74c3c' }
      ]);
    } else if (vocal === "しません") {
      vocalColor = new echarts.graphic.LinearGradient(0, 0, 1, 1, [
        { offset: 0, color: '#9b59b6' },
        { offset: 1, color: '#f1c40f' }
      ]);
    } else if (vocal === "浦島坂田船") {
      vocalColor = '#3498db';
    }

    const children = Object.keys(creators).map(cName => {
      return {
        name: cName,
        value: creators[cName].length,
        children: creators[cName],
        itemStyle: { color: vocalColor }
      };
    });

    return {
      name: vocal,
      children: children,
      itemStyle: { color: vocalColor }
    };
  });
}

// =======================================================
// 3. グラフを描画する部分
// =======================================================
function drawChart(treeData) {
  const option = {
    tooltip: { 
      formatter: info => `${info.name}` 
    },
    series: [{
      type: 'sunburst',
      data: treeData,
      radius: ['0%', '95%'],
      nodeClick: 'rootToNode',
      emphasis: { focus: 'ancestor' },
      label: {
        show: true,
        formatter: '{b}',
        overflow: 'truncate'
      },
      levels: [
        {}, 
        { r0: '0%', r: '40%', label: { rotate: 'radial', align: 'center' } }, 
        { r0: '40%', r: '85%', label: { rotate: 'radial', align: 'right' } }, 
        { r0: '85%', r: '95%', itemStyle: { opacity: 0 }, label: { show: false } } 
      ]
    }]
  };

  chart.setOption(option);

  // =======================================================
  // グラフをクリックしたときの連動処理
  // =======================================================
  chart.on('click', function (params) {
    const outputList = document.querySelector('#output-list');
    if (!outputList) return;

    // クリックされたら、まずは中身をリセットする
    outputList.textContent = "";

    if (!params.data || !params.data.children) return;

    const clickedName = params.data.name;
    const depth = params.treePathInfo.length; // 層の深さ（2=ボーカル, 3=クリエイター）

    // タイトル（h5）を作成して追加
    const title = document.createElement('h5');
    
    if (depth === 2) {
      title.textContent = "【" + clickedName + "】のオリジナル楽曲一覧";
    } else if (depth === 3) {
      title.textContent = "【" + clickedName + "】さんの提供楽曲リスト";
    }
    outputList.appendChild(title);

    // --- ここからリストに曲を追加していく処理 ---
    
    if (depth === 3) {
      // 💡【2層目：クリエイターがクリックされたとき】
      // そのクリエイターの曲（配列）をそのままループで回す
      const songs = params.data.children;
      for (let i = 0; i < songs.length; i++) {
        createSongItem(songs[i], outputList);
      }
    } else if (depth === 2) {
      // 【1層目：ボーカルがクリックされたとき】
      // 「クリエイター」の塊が複数入っているので、2重のループで中の曲をすべて取り出す
      const creators = params.data.children;
      const addedSongs = []; // 重複して同じ曲を表示しないためのメモ帳

      for (let i = 0; i < creators.length; i++) {
        const songs = creators[i].children; // 各クリエイターが持つ曲の配列
        
        for (let j = 0; j < songs.length; j++) {
          const song = songs[j];
          
          // まだリストに追加していない曲だけを表示する（重複ブロック）
          if (!addedSongs.includes(song.name)) {
            createSongItem(song, outputList);
            addedSongs.push(song.name); // 追加した曲名をメモ
          }
        }
      }
    }
  });
}

// 曲の要素を作って画面に追加する共通の関数
function createSongItem(song, targetElement) {
  const item = document.createElement('div');
  item.classList.add('song-item'); 

  const songNameSpan = document.createElement('strong');
  songNameSpan.classList.add('song-name'); 
  songNameSpan.textContent = song.name;    

  const songDetailSpan = document.createElement('span');
  songDetailSpan.classList.add('song-detail'); 
  songDetailSpan.textContent = "（作詞: " + song.lyric + " / 作曲: " + song.compose + " / 編曲: " + song.arrange + "）";

  item.appendChild(songNameSpan);
  item.appendChild(songDetailSpan);
  targetElement.appendChild(item);
}

// =======================================================
// 4. 実行部分
// =======================================================
fetch(csvPath)
  .then(response => response.text())
  .then(csvText => {
    const csvArray = csvToArray(csvText);
    const treeData = buildTreeData(csvArray);
    drawChart(treeData);
  });