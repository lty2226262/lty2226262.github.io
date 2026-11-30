const reconstructionConfig = {
  "rigs": {
    "waymo": {
      "label": "Waymo",
      "cameras": [
        {
          "label": "Front",
          "position": [
            1,
            0.5
          ]
        },
        {
          "label": "Front left",
          "position": [
            0,
            0.5
          ]
        },
        {
          "label": "Front right",
          "position": [
            2,
            0.5
          ]
        },
        {
          "label": "Side left",
          "position": [
            0.5,
            1.5
          ]
        },
        {
          "label": "Side right",
          "position": [
            1.5,
            1.5
          ]
        }
      ]
    },
    "argoverse": {
      "label": "Argoverse",
      "cameras": [
        {
          "label": "Front",
          "position": [
            1,
            0
          ]
        },
        {
          "label": "Front left",
          "position": [
            0,
            0
          ]
        },
        {
          "label": "Front right",
          "position": [
            2,
            0
          ]
        },
        {
          "label": "Side left",
          "position": [
            0,
            1
          ]
        },
        {
          "label": "Side right",
          "position": [
            2,
            1
          ]
        },
        {
          "label": "Rear left",
          "position": [
            0.5,
            2
          ]
        },
        {
          "label": "Rear right",
          "position": [
            1.5,
            2
          ]
        }
      ]
    }
  },
  "scenes": [
    {
      "name": "merge",
      "label": "Merging",
      "dataset": "physicalai"
    },
    {
      "name": "waterfront",
      "label": "Waterfront",
      "dataset": "physicalai"
    },
    {
      "name": "residential",
      "label": "Residential",
      "dataset": "physicalai"
    },
    {
      "name": "roadworks",
      "label": "Roadworks",
      "dataset": "physicalai"
    },
    {
      "name": "junction",
      "label": "Junction",
      "dataset": "physicalai"
    },
    {
      "name": "night",
      "label": "Nighttime",
      "dataset": "physicalai"
    },
    {
      "name": "waymo-residential",
      "label": "Residential",
      "dataset": "waymo"
    },
    {
      "name": "waymo-crossing",
      "label": "Crossing",
      "dataset": "waymo"
    },
    {
      "name": "waymo-rain",
      "label": "Rainy intersection",
      "dataset": "waymo"
    },
    {
      "name": "argoverse-boulevard",
      "label": "Boulevard",
      "dataset": "argoverse"
    },
    {
      "name": "argoverse-crossing",
      "label": "Crossing",
      "dataset": "argoverse"
    },
    {
      "name": "argoverse-dusk",
      "label": "Dusk",
      "dataset": "argoverse"
    }
  ]
};
